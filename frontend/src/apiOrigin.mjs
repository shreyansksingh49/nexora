export function apiOrigin(input, production) {
  const raw = input === undefined ? (production ? "/" : "http://localhost:5000") : input.trim();
  if (raw === "/") return raw;
  const error = new Error("VITE_API_URL must be / or an HTTPS origin without credentials, path or query. Local HTTP is for development only.");
  if (!/^https?:\/\/[^\s@/?#\\]+\/?$/i.test(raw)) throw error;
  let url;
  try { url = new URL(raw); } catch { throw error; }
  const host = url.hostname.replace(/\.$/, "");
  const local = /^(localhost|.*\.localhost|127\..*|0\.0\.0\.0|\[::1\]|\[::\])$/.test(host);
  if (production ? (local || url.protocol !== "https:") : (!local && url.protocol !== "https:")) throw error;
  return url.origin;
}
