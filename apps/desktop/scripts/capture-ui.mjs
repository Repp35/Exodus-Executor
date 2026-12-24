// Capture the actual Exodus frontend from a local checkout. No mockup.
// Usage (from the repository root): node apps/desktop/scripts/capture-ui.mjs
// An isolated, temporary browser session is used; real user data is untouched.
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { mkdir, readFile, rename, rm, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, relative, join, extname, isAbsolute } from 'node:path';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';

const repo = resolve(process.argv[2] || '.');
const desktop = existsSync(join(repo, 'apps/desktop/frontend/index.html'))
  ? join(repo, 'apps/desktop') : repo;
const root = join(desktop, 'frontend');
assert(existsSync(join(root, 'index.html')), 'Execute na raiz do Exodus-Executor ou passe o caminho do repositório.');
const require = createRequire(join(desktop, 'package.json'));
let playwright;
try { playwright = require(process.env.EXODUS_PLAYWRIGHT_MODULE || 'playwright'); }
catch { throw new Error('Em apps/desktop, instale playwright com: npm install --no-save --package-lock=false playwright'); }

const engine = process.env.EXODUS_BROWSER || 'webkit';
assert(['webkit', 'chromium'].includes(engine), 'EXODUS_BROWSER deve ser webkit ou chromium.');
const out = resolve(process.env.EXODUS_CAPTURE_DIR || join(repo, 'exodus-capturas'));
await mkdir(out, { recursive: true });
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.ttf':'font/ttf'};
const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    const rel = relative(root, file);
    if (rel.startsWith('..') || isAbsolute(rel) || !(await stat(file)).isFile()) {
      res.writeHead(404).end(); return;
    }
    res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(await readFile(file));
  } catch { res.writeHead(404).end(); }
});
await new Promise((accept, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', accept);
});
const url = 'http://127.0.0.1:' + server.address().port + '/';
const themes = [['Kawaii','kawaii'], ['Ghost Inc','ghost'], ['Claro','claro'], ['Escuro','escuro']];
const viewport = { width: 1000, height: 680 };
let browser;
let videoContext, screenshotContext, recording;
const errors = [];
const noteErrors = page => page.on('pageerror', error => errors.push(error.message));
async function ready(page) {
  await page.waitForFunction(() => {
    const w = window.Exodus;
    return w?.Files && w.Options?.theme && w.Root &&
      !w.Root.hidden && getComputedStyle(w.Root).visibility !== 'hidden' &&
      w.Root.getBoundingClientRect().width > 0;
  }, undefined, { timeout: 20000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1400);
}
async function theme(page, name) {
  await page.evaluate(name => window.Exodus.Options.theme.SetValue(name), name);
  await page.waitForTimeout(1000);
  assert.equal(await page.evaluate(() => Exodus.Options.theme.Value), name);
}
async function go(page, id) {
  await page.locator('[data-page="' + id + '"]').click();
  await page.waitForFunction(id => Exodus.Active === id, id);
  await page.waitForTimeout(500);
}
try {
  browser = await playwright[engine].launch({ headless: true });
  // Freeze motion only for still images; the separate video context keeps real animations.
  const stillViewport = { width: 1080, height: 760 };
  screenshotContext = await browser.newContext({ viewport: stillViewport, deviceScaleFactor: 2, reducedMotion: 'reduce' });
  const page = await screenshotContext.newPage();
  noteErrors(page);
  await page.goto(url);
  await ready(page);
  await page.evaluate(() => Exodus.SelectTab('executor'));
  // Mimic a transparent desktop window without changing the repository CSS.
  await page.addStyleTag({ content: 'html, body { background: transparent !important; }' });
  for (const [name, filename] of themes) {
    await theme(page, name);
    await page.evaluate(async () => {
      Exodus.Motion.finishTheme();
      document.activeElement?.blur();
      await Promise.all(Array.from(Exodus.Root.querySelectorAll('img'), img => img.decode().catch(() => {})));
    });
    await page.waitForFunction(() => {
      const root = Exodus.Root;
      return !root.classList.contains('theme-in') && !document.querySelector('.theme-snapshot') &&
        Number(getComputedStyle(root).opacity) >= 0.99 &&
        Number(getComputedStyle(document.querySelector('#page-executor')).opacity) >= 0.99;
    });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const rect = await page.locator('.window').boundingBox();
    assert(rect && rect.width > 0, 'Janela não encontrada: ' + name);
    const pad = 96;
    const x = Math.max(0, Math.floor(rect.x) - pad);
    const y = Math.max(0, Math.floor(rect.y) - pad);
    const width = Math.min(stillViewport.width - x, Math.ceil(rect.x + rect.width + pad) - x);
    const height = Math.min(stillViewport.height - y, Math.ceil(rect.y + rect.height + pad) - y);
    assert(width >= rect.width + 2 * pad && height >= rect.height + 2 * pad, "Margem insuficiente: " + name);
    const imagePath = join(out, filename + '.png');
    const full = join(out, filename + ".full.png");
    await page.screenshot({ path: full, omitBackground: true, clip: {x,y,width,height} });
    const crop = spawnSync("bash", [join(desktop, "scripts/trim-shadow.sh"), full, imagePath, String(pad * 2)], { encoding: "utf8" });
    assert.equal(crop.status, 0, crop.stderr || "Falha ao recortar a sombra");
    await rm(full);
    const png = await readFile(imagePath);
    assert(png[25] === 6 || png[25] === 4, 'PNG sem canal alfa: ' + filename);
    console.log('PNG transparente:', filename + '.png');
  }
  await screenshotContext.close();
  screenshotContext = undefined;

  // Video opens the UI from scratch, then exercises real interactions.
  videoContext = await browser.newContext({ viewport, recordVideo: { dir: join(out, '.recording'), size: viewport } });
  const videoPage = await videoContext.newPage();
  noteErrors(videoPage);
  recording = videoPage.video();
  await videoPage.goto(url);
  await ready(videoPage);
  await videoPage.waitForTimeout(800);
  const startCount = await videoPage.evaluate(() => Exodus.Files.db.tabs.length);
  await videoPage.locator('#tab-plus').click();
  await videoPage.waitForFunction(count => Exodus.Files.db.tabs.length === count + 1, startCount);
  await videoPage.locator('.cm-content').click();
  await videoPage.keyboard.insertText('-- Teste de interface\nlocal projeto = "Exodus"\nprint(projeto)');
  await videoPage.waitForFunction(() => Exodus.Files.active()?.text.includes('local projeto ='));
  await videoPage.waitForTimeout(700);
  await videoPage.getByLabel('Salvar script (Ctrl+S)', { exact: true }).click();
  await videoPage.getByLabel('Nome do script', { exact: true }).fill('Teste de interface.luau');
  await videoPage.getByRole('button', {name:'Salvar', exact:true}).click();
  await videoPage.waitForFunction(() => Exodus.Files.db.saved.some(s => s.name === 'Teste de interface.luau'));
  await videoPage.locator('.dialog').waitFor({state:'hidden'});
  assert(await videoPage.evaluate(() => Exodus.Files.flush()), 'Falha ao persistir o script');
  await videoPage.waitForTimeout(800);
  await go(videoPage, 'scripts');
  await videoPage.locator('#script-search').fill('Teste de interface');
  await videoPage.waitForTimeout(650);
  await videoPage.locator('#page-scripts .savedList').getByRole('button', {name:'Teste de interface.luau',exact:true}).click();
  await videoPage.waitForFunction(() => Exodus.Active === 'executor');
  await videoPage.waitForTimeout(500);
  // Create another draft and use the actual open-tab picker.
  await videoPage.locator('#tab-plus').click();
  await videoPage.waitForTimeout(350);
  await videoPage.locator('.tabsPicker').click();
  await videoPage.locator('#open-tab-search').fill('Teste de interface');
  await videoPage.locator('.dialog').getByRole('button', {name:'Teste de interface.luau',exact:true}).click();
  await videoPage.waitForTimeout(700);
  for (const [name] of themes) {
    await theme(videoPage, name);
    await videoPage.waitForTimeout(800);
  }
  assert(await videoPage.evaluate(() => Exodus.Files.flush()), 'Falha ao persistir a sessão');
  await videoPage.reload();
  await ready(videoPage);
  assert(await videoPage.evaluate(() => Exodus.Files.db.saved.some(s => s.name === 'Teste de interface.luau')));
  await go(videoPage, 'scripts');
  await videoPage.waitForTimeout(900);
  await go(videoPage, 'executor');
  await videoPage.waitForTimeout(800);

  // The countdown is a rounded inset bar, not a full-width, clipped line.
  await videoPage.evaluate(() => Exodus.Notify('Interface', 'Teste da notificação', 'success', 2400));
  const toast = videoPage.locator('.toast');
  const bar = toast.locator('.timeLeft');
  await bar.waitFor({state:'visible'});
  const startBar = await bar.evaluate(n => {
    const css = getComputedStyle(n);
    return { width: parseFloat(css.width), left: parseFloat(css.left),
      bottom: parseFloat(css.bottom), radius: parseFloat(css.borderTopLeftRadius),
      available: n.parentElement.clientWidth };
  });
  assert(startBar.left > 0 && startBar.bottom > 0 && startBar.radius >= 1.5 &&
    startBar.width < startBar.available, 'Barra do toast sem margem ou arredondamento');
  await videoPage.waitForTimeout(500);
  assert(await bar.evaluate(n => parseFloat(getComputedStyle(n).width)) < startBar.width,
    'O contador do toast não diminuiu');
  await toast.waitFor({state:'detached', timeout:6000});

  // Record the native-style window closing animation in the browser preview.
  await videoPage.locator('#btn-close').click();
  await videoPage.locator('.dialog').getByRole('button', {name:'Fechar',exact:true}).waitFor();
  await videoPage.evaluate(() => {
    window.__exodusClosingFrames = [];
    const frame = () => {
      if (!Exodus.Root.isConnected) return;
      if (Exodus.closing) window.__exodusClosingFrames.push(Number(getComputedStyle(Exodus.Root).opacity));
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  await videoPage.locator('.dialog').getByRole('button', {name:'Fechar',exact:true}).click();
  await videoPage.waitForFunction(() => !Exodus.Root.isConnected, undefined, {timeout:10000});
  assert(await videoPage.evaluate(() => window.__exodusClosingFrames.some(opacity => opacity > 0 && opacity < 0.99)),
    'O fechamento não apresentou quadros intermediários');
  await videoPage.waitForTimeout(350);
  await videoContext.close();
  videoContext = undefined;
  const webm = join(out, 'exodus-teste.webm');
  await rename(await recording.path(), webm);
  recording = undefined;
  // MP4 is convenient for Android playback; retain WebM if FFmpeg isn't available.
  const converted = spawnSync('ffmpeg', ['-y','-i',webm,'-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart',join(out,'exodus-teste.mp4')], {stdio:'ignore'});
  if (converted.status === 0) console.log('Vídeo:', 'exodus-teste.mp4');
  else console.log('Vídeo:', 'exodus-teste.webm');
  if (errors.length) throw new Error('Erros JavaScript observados: ' + errors.join('; '));
  console.log('Capturas concluídas em', out);
} finally {
  await screenshotContext?.close().catch(() => {});
  await videoContext?.close().catch(() => {});
  if (recording) {
    try {
      await rename(await recording.path(), join(out, 'exodus-teste-parcial.webm'));
    } catch (error) { console.warn('Não foi possível preservar a gravação parcial:', error.message); }
  }
  await browser?.close().catch(() => {});
  await new Promise(accept => server.close(accept));
  await rm(join(out, '.recording'), { recursive:true, force:true });
}
