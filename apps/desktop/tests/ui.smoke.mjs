import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve, relative, extname, isAbsolute } from "node:path";
import { chromium } from "playwright";

const root = fileURLToPath(new URL("../dist/", import.meta.url));
const config = JSON.parse(await readFile(new URL("../src-tauri/tauri.conf.json", import.meta.url), "utf8"));
const csp = Object.entries(config.app.security.csp).map(([key, value]) => `${key} ${value}`).join("; ");
const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".ttf": "font/ttf", ".webp": "image/webp" };
const server = createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    const file = resolve(root, "." + (path === "/" ? "/index.html" : path));
    const rel = relative(root, file);
    if (rel.startsWith("..") || isAbsolute(rel)) { res.writeHead(403).end(); return; }
    const body = await readFile(file);
    res.writeHead(200, { "Content-Type": mime[extname(file)] || "application/octet-stream", "Content-Security-Policy": csp });
    res.end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
let browser;
try {
  browser = await chromium.launch({ headless: true, executablePath: process.env.EXODUS_CHROMIUM_PATH || undefined });
  const page = await browser.newPage({ viewport: { width: 1000, height: 680 }, reducedMotion: "reduce" });
  const errors = [], violations = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(() => {
    window.cspViolations = [];
    document.addEventListener("securitypolicyviolation", e => window.cspViolations.push(e.violatedDirective));
  });
  await page.route("https://scriptblox.com/api/script/search?**", async route => {
    const q = new URL(route.request().url()).searchParams.get("q");
    if (q === "offline") return route.abort("failed");
    if (q === "old") await new Promise(resolve => setTimeout(resolve, 600));
    await route.fulfill({ json: { result: { scripts: [{
      _id: q, title: q === "html" ? "<img src=x onerror=alert(1)>" : q,
      script: 'print("catalog")', scriptType: "free", isPatched: false,
    }] } } });
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.Exodus?.Options?.theme && !Exodus.Root.hidden);
  await page.evaluate(() => Exodus.EngineReady);
  assert.equal(await page.evaluate(() => Exodus.EngineStatus.state), "unavailable");
  assert.equal(await page.locator("#status-dot").getAttribute("aria-label"), "Roblox não conectado");
  assert.deepEqual(await page.evaluate(() => {
    Exodus.SetClients([{ id: "123", name: "Roblox", state: "attached" }]);
    return Exodus.SelectedClientIds();
  }), ["123"]);
  assert.deepEqual(await page.evaluate(() => {
    Exodus.SetClients([
      { id: "123", name: "Roblox 1", state: "attached" },
      { id: "456", name: "Roblox 2", state: "attached" },
    ]);
    return Exodus.SelectedClientIds();
  }), []);
  assert.deepEqual(await page.evaluate(() => {
    Exodus.SetClients([{ id: "456", name: "Roblox", state: "attached" }]);
    return Exodus.SelectedClientIds();
  }), ["456"]);
  assert.deepEqual(await page.evaluate(() => {
    Exodus.SetClients([{ id: "456", name: "Roblox", state: "detected" }]);
    return Exodus.SelectedClientIds();
  }), []);
  await page.evaluate(() => Exodus.SetClients([]));
  assert.equal(await page.evaluate(() => Exodus.Options.autoExecute.Element.inert), false);

  await page.locator('[data-page="search"]').click();
  const query = page.locator("#catalog-search");
  await query.fill("old");
  await page.waitForRequest(request => request.url().includes("q=old"));
  await query.fill("new");
  await page.waitForFunction(() => document.querySelector(".onlineState").textContent === "ScriptBlox");
  await page.waitForTimeout(700);
  assert.equal(await page.locator(".catalogCard b").textContent(), "new");
  await page.locator('.catalogCard button[aria-label="Abrir no editor"]').click();
  await page.waitForFunction(() => Exodus.Active === "executor");
  assert.equal(await page.evaluate(() => Exodus.Files.active().text), 'print("catalog")');
  await page.locator('button[aria-label="Salvar script (Ctrl+S)"]').click();
  await page.getByRole("textbox", { name: "Nome do script", exact: true }).fill("Smoke salvo");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await page.waitForFunction(() => !Exodus.Modal && Exodus.Files.db.saved.length === 1);
  await page.evaluate(() => Exodus.Files.flush());
  violations.push(...await page.evaluate(() => window.cspViolations));
  await page.reload();
  await page.waitForFunction(() => window.Exodus?.Options?.theme && !Exodus.Root.hidden);
  assert.equal(await page.evaluate(() => Exodus.Files.active().text), "");
  assert.equal(await page.evaluate(() => Exodus.Files.db.tabs.length), 1);

  await page.locator('[data-page="search"]').click();
  assert.equal(await page.evaluate(() => Exodus.Files.db.saved[0].name), "Smoke salvo.luau");
  await query.fill("html");
  await page.waitForFunction(() => document.querySelector(".onlineState").textContent === "ScriptBlox");
  assert.equal(await page.locator(".catalogCard b img").count(), 0);
  await query.fill("offline");
  await page.waitForFunction(() => document.querySelector(".onlineState").textContent === "Busca online indisponível");
  await query.fill("");
  await page.waitForFunction(() => document.querySelectorAll(".catalogCard").length > 0);
  await page.evaluate(() => Exodus.SelectTab("executor"));
  await page.locator("#play").click();
  await page.waitForFunction(() => document.body.textContent.includes("Execução indisponível"));

  for (const theme of ["Kawaii", "Ghost Inc", "Claro", "Escuro"]) {
    await page.evaluate(theme => Exodus.Options.theme.SetValue(theme), theme);
    assert.equal(await page.evaluate(() => Exodus.Options.theme.Value), theme);
  }
  for (const width of [360, 840, 1280]) {
    await page.setViewportSize({ width, height: 720 });
    await page.evaluate(() => Exodus.SetViewportMode(true));
    await page.waitForTimeout(100);
    assert(await page.locator("#play").isVisible());
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  }
  await page.setViewportSize({ width: 1000, height: 680 });
  await page.evaluate(() => { Exodus.Options.theme.SetValue("Ghost Inc"); Exodus.SelectTab("executor"); });
  await page.waitForTimeout(500);
  const output = new URL("../test-results/", import.meta.url);
  await mkdir(output, { recursive: true });
  await page.screenshot({ path: fileURLToPath(new URL("workspace.png", output)) });
  assert.deepEqual(errors, []);
  violations.push(...await page.evaluate(() => window.cspViolations));
  assert.deepEqual(violations, []);
  console.log("UI: busca, cancelamento, offline, persistência, indisponibilidade, temas, viewport e CSP passaram.");
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
