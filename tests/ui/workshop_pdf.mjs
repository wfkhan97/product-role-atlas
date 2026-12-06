// Prints the workshop guide (web/workshop.html) to web/workshop.pdf, the file its Download button serves. Run it after
// every change to the page, from the repository's root: `node tests/ui/workshop_pdf.mjs`. It starts tests/ui/serve.mjs
// on its own port, opens /workshop in the light theme with the print styles, and writes Letter pages. The fonts come
// from Google Fonts, so it needs the network. tests/web/workshop.test.mjs fails when the PDF is older than the page:
// a hash of the page's file is written as a comment line after the PDF's %%EOF here (readers ignore it) and compared
// there. CHROME_PATH names a Chrome to use where Playwright's own browser is not installed.
import { chromium } from "@playwright/test";
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const PORT = +process.env.PORT || 8797;
export const stamp = html => crypto.createHash("sha256").update(html).digest("hex").slice(0, 16);

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = spawn(process.execPath, [path.join(ROOT, "tests", "ui", "serve.mjs")], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: ["ignore", "pipe", "inherit"] });
  try {
    await new Promise((ok, no) => { server.stdout.on("data", d => /serve\.mjs:/.test(String(d)) && ok()); server.on("exit", () => no(new Error("serve.mjs stopped"))); setTimeout(() => no(new Error("serve.mjs did not start")), 15000); });
    const html = fs.readFileSync(path.join(ROOT, "web", "workshop.html"), "utf8");
    const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
    const page = await browser.newPage();
    await page.addInitScript(() => { try { localStorage.setItem("theme", "light"); } catch { } });
    await page.goto(`http://localhost:${PORT}/workshop`, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    await page.emulateMedia({ media: "print", colorScheme: "light" });
    const out = path.join(ROOT, "web", "workshop.pdf");
    await page.pdf({ path: out, printBackground: true, preferCSSPageSize: true, tagged: true });
    await browser.close();
    fs.appendFileSync(out, `\n% workshop-guide ${stamp(html)}\n`);
    console.log("workshop_pdf: wrote web/workshop.pdf, " + stamp(html));
  } finally { server.kill(); }
}
