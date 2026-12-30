import { chromium } from "playwright";
import fs from "node:fs";

const base = "http://localhost:5050";
const browser = await chromium.launch({ headless: true });
const report = [];

fs.mkdirSync("test-results", { recursive: true });

try {
    for (const viewport of [
        { width: 1440, height: 900 },
        { width: 390, height: 844 }
    ]) {
        const device = viewport.width > 768 ? "desktop" : "mobile";

        const context = await browser.newContext({
            viewport,
            reducedMotion: "reduce"
        });

        const page = await context.newPage();
        const errors = [];
        const failedRequests = [];

        page.on("pageerror", error => errors.push(error.message));

        page.on("requestfailed", request => {
            failedRequests.push({
                url: request.url(),
                error: request.failure()?.errorText
            });
        });

        for (const route of [
            "#home",
            "#scanner",
            "#history",
            "#community",
            "#guidance"
        ]) {
            console.log(`\n===== ${device.toUpperCase()} ${route} =====`);

            const response = await page.goto(base + "/" + route, {
                waitUntil: "domcontentloaded",
                timeout: 30000
            });

            await page.waitForTimeout(3500);

            const info = await page.evaluate(() => {
                const visible = el =>
                    el.getClientRects().length > 0 &&
                    getComputedStyle(el).visibility !== "hidden";

                return {
                    title: document.title,

                    headings: [...document.querySelectorAll("h1,h2,h3")]
                        .filter(visible)
                        .map(el => el.innerText.trim()),

                    buttons: [...document.querySelectorAll("button")]
                        .filter(visible)
                        .map(el => ({
                            text: el.innerText.trim(),
                            label: el.getAttribute("aria-label"),
                            type: el.type
                        })),

                    inputs: [...document.querySelectorAll("input,textarea,select")]
                        .filter(visible)
                        .map(el => ({
                            tag: el.tagName,
                            type: el.type,
                            id: el.id,
                            name: el.name,
                            placeholder: el.placeholder,
                            label: el.getAttribute("aria-label")
                        })),

                    links: [...document.querySelectorAll("a[href]")]
                        .filter(visible)
                        .map(el => ({
                            text: el.innerText.trim(),
                            href: el.getAttribute("href")
                        })),

                    horizontalOverflow:
                        document.documentElement.scrollWidth >
                        window.innerWidth + 2
                };
            });

            const entry = {
                device,
                route,
                status: response?.status(),
                ...info
            };

            report.push(entry);

            console.log(JSON.stringify(entry, null, 2));

            await page.screenshot({
                path: `test-results/${device}-${route.slice(1)}.png`,
                fullPage: true,
                timeout: 15000
            });
        }

        console.log("\nPAGE ERRORS:", JSON.stringify(errors));
        console.log("FAILED REQUESTS:", JSON.stringify(failedRequests));

        report.push({ device, errors, failedRequests });

        await context.close();
    }
} finally {
    await browser.close();

    fs.writeFileSync(
        "test-results/ui-discovery.json",
        JSON.stringify(report, null, 2)
    );
}

console.log("\n===== UI DISCOVERY COMPLETED =====");