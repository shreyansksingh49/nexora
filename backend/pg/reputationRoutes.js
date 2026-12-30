import { accountRoutes } from "./account.js";
import { privacyRoutes } from "./privacy.js";
import { familyRoutes } from "./family.js";
import { userLogins, userReports } from "../security.js";
import { fileReport, mine } from "./moderation/evidence.js";
import { feedback } from "./analytics.js";
import { moderation } from "./moderation/routes.js";
import express from "express";
import { rateLimit } from "express-rate-limit";

import {
  randomBytes,
  randomUUID,
  createHash,
  scrypt,
  timingSafeEqual,
} from "node:crypto";

import { promisify } from "node:util";

import db from "./db.js";

import { lookupReputation } from "./reportStore.js";

const router = express.Router();
const scryptAsync = promisify(scrypt);

const SESSION_DURATION = 8 * 60 * 60 * 1000;

router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: {
    error: "Too many attempts. Try again later.",
  },
});

const reportLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  message: {
    error: "Report limit reached.",
  },
});

const lookupLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 60,
  message: {
    error: "Lookup limit reached.",
  },
});

function validCredentials(username, password) {
  return (
    typeof username === "string" &&
    /^[a-z0-9_]{3,24}$/.test(username) &&
    typeof password === "string" &&
    password.length >= 12 &&
    password.length <= 128
  );
}

async function hashPassword(password, salt) {
  return scryptAsync(password, Buffer.from(salt, "hex"), 64, {
    N: 32768,
    r: 8,
    p: 3,
    maxmem: 64 * 1024 * 1024,
  });
}

function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

// Authentication middleware

export async function requireAuth(req, res, next) {
  const authorization = req.get("Authorization") || "";

  const match = authorization.match(/^Bearer ([a-f0-9]{64})$/i);

  if (!match) {
    return res.status(401).json({
      error: "Login required.",
    });
  }

  const tokenHash = hashToken(match[1]);

  const user = await db
    .prepare(
      `
    SELECT auth_users.id, auth_users.username
    FROM auth_sessions
    JOIN auth_users
      ON auth_users.id = auth_sessions.user_id
    WHERE token_hash = ?
      AND expires_at > ?
  `,
    )
    .get(tokenHash, Date.now());

  if (!user) {
    return res.status(401).json({
      error: "Session expired or invalid.",
    });
  }

  req.user = user;
  req.sessionHash = tokenHash;

  next();
}

// Register

router.post("/register", authLimiter, async (req, res, next) => {
  try {
    const username =
      typeof req.body?.username === "string"
        ? req.body.username.trim().toLowerCase()
        : "";

    const password = req.body?.password;

    if (!validCredentials(username, password)) {
      return res.status(400).json({
        error:
          "Username must be 3-24 letters, numbers or underscores. Password must be 12-128 characters.",
      });
    }

    const salt = randomBytes(16).toString("hex");

    const passwordHash = (await hashPassword(password, salt)).toString("hex");

    const result = await db
      .prepare(
        `
      INSERT INTO auth_users (
        id, username, password_hash, salt
      )
      VALUES (?, ?, ?, ?)
      ON CONFLICT(username) DO NOTHING
    `,
      )
      .run(randomUUID(), username, passwordHash, salt);

    if (Number(result.changes) === 0) {
      return res.status(409).json({
        error: "Username unavailable.",
      });
    }

    res.status(201).json({
      success: true,
      message: "Account created successfully.",
    });
  } catch (error) {
    next(error);
  }
});

// Login

router.post("/login", authLimiter, userLogins, async (req, res, next) => {
  try {
    const username =
      typeof req.body?.username === "string"
        ? req.body.username.trim().toLowerCase()
        : "";

    const password = req.body?.password;

    if (!validCredentials(username, password)) {
      return res.status(401).json({
        error: "Invalid username or password.",
      });
    }

    const user = await db
      .prepare(
        `
      SELECT id, username, password_hash, salt
      FROM auth_users
      WHERE username = ?
    `,
      )
      .get(username);

    const candidateHash = await hashPassword(
      password,
      user?.salt || "0".repeat(32),
    );

    return db
      .atomic(async () => {
        if (
          !user ||
          !(await db
            .prepare("SELECT 1 FROM auth_users WHERE id=? AND password_hash=?")
            .get(user.id, user.password_hash)) ||
          !timingSafeEqual(
            candidateHash,
            Buffer.from(user.password_hash, "hex"),
          )
        ) {
          return res.status(401).json({
            error: "Invalid username or password.",
          });
        }

        const token = randomBytes(32).toString("hex");

        await db
          .prepare(
            `
      DELETE FROM auth_sessions
      WHERE expires_at <= ?
    `,
          )
          .run(Date.now());

        await db
          .prepare(
            `
      INSERT INTO auth_sessions (
        token_hash, user_id, expires_at
      )
      VALUES (?, ?, ?)
    `,
          )
          .run(hashToken(token), user.id, Date.now() + SESSION_DURATION);

        // Retain the five newest sessions per account.
        await db
          .prepare(
            "DELETE FROM auth_sessions WHERE user_id=? AND nx_order NOT IN (SELECT nx_order FROM auth_sessions WHERE user_id=? ORDER BY nx_order DESC LIMIT 5)",
          )
          .run(user.id, user.id);
        return { token, user: { id: user.id, username: user.username } };
      })
      .then((data) => {
        if (!res.headersSent) res.json({ success: true, ...data });
      });
  } catch (error) {
    next(error);
  }
});

// Current user

router.get("/me", requireAuth, (req, res) => {
  res.json({
    user: req.user,
  });
});

router.post("/logout-all", requireAuth, async (req, res) => {
  await db
    .prepare("DELETE FROM auth_sessions WHERE user_id=?")
    .run(req.user.id);
  res.json({ success: true });
});

// Logout

router.post("/logout", requireAuth, async (req, res) => {
  await db
    .prepare(
      `
    DELETE FROM auth_sessions
    WHERE token_hash = ?
  `,
    )
    .run(req.sessionHash);

  res.json({
    success: true,
    message: "Logged out successfully.",
  });
});

moderation(router, requireAuth);
await feedback(router, requireAuth);
await familyRoutes(router, requireAuth);
privacyRoutes(router, requireAuth, hashPassword);
await accountRoutes(router, requireAuth, hashPassword);

router.get("/my-reports", requireAuth, lookupLimiter, mine);
// Submit fraud report

router.post(
  "/report",
  requireAuth,
  reportLimiter,
  userReports,
  express.json({
    type: "application/vnd.nexora-report+json",
    limit: "3300kb",
    inflate: false,
  }),
  requireAuth,
  async (req, res, next) => {
    try {
      return await fileReport(req, res);
    } catch (error) {
      if (
        [
          "UPI ID is required.",
          "Unsupported UPI ID format.",
          "Invalid report category.",
        ].includes(error.message)
      ) {
        return res.status(400).json({
          error: error.message,
        });
      }

      next(error);
    }
  },
);

// Lookup reviewed reports

router.post("/lookup", requireAuth, lookupLimiter, async (req, res, next) => {
  try {
    res.json(await lookupReputation(req.body?.upiId));
  } catch (error) {
    if (
      ["UPI ID is required.", "Unsupported UPI ID format."].includes(
        error.message,
      )
    ) {
      return res.status(400).json({
        error: error.message,
      });
    }

    next(error);
  }
});

router.use((error, req, res, next) => {
  if (error.status === 415)
    return res.status(415).json({ error: "Unsupported encoding." });
  if (error.status === 413)
    return res.status(413).json({ error: "Screenshot too large." });
  if (error.status === 400)
    return res.status(400).json({ error: "Invalid request." });
  console.error("Reputation API error:", error.name);

  res.status(500).json({
    error: "Reputation service unavailable.",
  });
});

export default router;
