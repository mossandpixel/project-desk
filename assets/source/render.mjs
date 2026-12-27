// Renders assets/icon.png, assets/cover.png and assets/screenshots/*.png from the files here.
// Needs Playwright: PLAYWRIGHT_CORE=/path/to/playwright-core [CHROME=/path/to/chrome] node assets/source/render.mjs
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const types = { '.html': 'text/html', '.mjs': 'text/javascript', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = createServer(async (req, res) => {
  const path = normalize(join(repo, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
  if (!path.startsWith(repo)) { res.writeHead(403).end(); return; }
  try { res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' }).end(await readFile(path)); }
  catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}/assets/source`;
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const shot = async (url, file, { width, height, scale = 1, ready = true, full = false }) => {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
  await page.goto(url);
  if (ready) await page.waitForSelector('body[data-ready="1"]', { timeout: 15000 });
  else await page.waitForTimeout(1500);
  await page.screenshot({ path: join(repo, file), fullPage: full, omitBackground: file.endsWith('icon.png') });
  await page.close();
  console.log(file);
};
await shot(`${base}/icon.svg`, 'assets/icon.png', { width: 256, height: 256, ready: false });
await shot(`${base}/demo.html?view=projects&expand=Checkout%20redesign`, 'assets/screenshots/projects.png', { width: 1280, height: 800, scale: 1.25 });
await shot(`${base}/demo.html?view=bots&theme=dark&expand=Code%20Reviewer`, 'assets/screenshots/bots.png', { width: 1280, height: 800, scale: 1.25 });
await shot(`${base}/demo.html?view=projects&preview=1`, 'assets/screenshots/preview.png', { width: 1280, height: 800, scale: 1.25 });
await shot(`${base}/demo.html?view=releases&expand=Gift%20cards`, 'assets/screenshots/releases.png', { width: 1280, height: 800, scale: 1.25 });
await shot(`${base}/cover.html`, 'assets/cover.png', { width: 1600, height: 1000, ready: false });
await browser.close();
server.close();
