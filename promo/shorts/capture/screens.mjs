// D（ツールの紹介）用に、アプリの本物の画面をスマホの大きさで撮る
// サーバーは立てず、http://swr.test/ への読み込みを手元のファイルで返す。広告（AdSense）は読み込まない（撮影で広告を表示させない）
// node capture/screens.mjs probe   → 画面の様子だけ見る
// node capture/screens.mjs         → public/app/*.png
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = path.resolve(ROOT, '../..');
const CHROME = 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe';
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json' };
const OUT = path.join(ROOT, 'public/app');
fs.mkdirSync(OUT, { recursive: true });
const probe = process.argv[2] === 'probe';

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2.77, isMobile: true, hasTouch: true });
await page.setRequestInterception(true);
page.on('request', (req) => {
  const u = new URL(req.url());
  if (/googlesyndication|doubleclick|googletagmanager|google-analytics|adservice|shinobi/.test(u.hostname)) return req.abort();
  if (u.hostname !== 'swr.test') return req.continue();
  let p = decodeURIComponent(u.pathname);
  if (p === '/') p = '/index.html';
  const f = path.join(SITE, p);
  if (!f.startsWith(SITE) || !fs.existsSync(f)) return req.respond({ status: 404, body: 'not found' });
  req.respond({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
});
await page.evaluateOnNewDocument(() => { try { localStorage.clear(); localStorage.setItem('swr_lang', 'ja'); } catch (e) { /* なし */ } });
await page.goto('http://swr.test/', { waitUntil: 'networkidle2' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const rects = {};
const rectOf = (sel) => page.evaluate((q) => { const els = [...document.querySelectorAll(q)].filter((e) => e.offsetParent !== null); if (!els.length) return null; const r = els.map((e) => e.getBoundingClientRect()); const x = Math.min(...r.map((a) => a.left)), y = Math.min(...r.map((a) => a.top)); return { x, y, w: Math.max(...r.map((a) => a.right)) - x, h: Math.max(...r.map((a) => a.bottom)) - y }; }, sel);
const shot = async (name) => { await wait(900); await page.screenshot({ path: path.join(OUT, name + '.png') }); console.log('shot', name); };
const visible = () => page.evaluate(() => [...document.querySelectorAll('section,[id$="-screen"],.screen')].filter((e) => e.offsetParent !== null).map((e) => e.id || e.className).slice(0, 12));

// 1) デモで始めて、最初の画面（気になるゲームをタップ）
await page.evaluate(() => window.loadDemo());
await wait(1500);
console.log('after demo', await visible());
await shot('1-tap');
if (probe) {
  console.log(await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.offsetParent !== null).map((b) => (b.getAttribute('onclick') || '') + ' | ' + b.textContent.trim().slice(0, 30)).slice(0, 20)));
  await browser.close();
  process.exit(0);
}

// 2) 5本タップして選んだ状態 → 「選び終わった」→ 4本から選ぶ画面
const cards = await page.$$('#grid-cards .grid-card');
console.log('grid cards', cards.length);
for (const i of [0, 1, 3, 5, 7]) if (cards[i]) { await cards[i].click(); await wait(250); }
await shot('2-tapped');
rects.grid = await rectOf('#grid-cards .grid-card');
await page.evaluate(() => window.gridNext());
await wait(1200);
await shot('2b-overlay');
console.log(await page.evaluate(() => [...document.querySelectorAll('#flow-overlay button')].map((b) => b.textContent.trim())));
await page.evaluate(() => { const b = document.querySelector('#flow-overlay button'); if (b) b.click(); });
await wait(1500);
console.log('after grid', await visible());
await shot('3-quad');
rects.quad = await rectOf('.quad-card');
rects.quadQ = await rectOf('#screen-quad .quad-q, #screen-quad [class*=quad-prompt], #screen-quad [class*=quad-head]');
const quads = await page.$$('.quad-card');
console.log('quad cards', quads.length);
if (quads[1]) { await quads[1].click(); await wait(500); await shot('4-quad-picked'); }

// 3) 結果画面。値引き一覧から、ありそうなウィッシュリストを作る（セール中は15本だけ、残りは定価）
const deals = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', fs.readdirSync(path.join(ROOT, 'data')).filter((f) => f.startsWith('deals-')).sort().pop()), 'utf8'));
const yen = (n) => '¥' + Math.round(n).toLocaleString('en-US');
const games = deals.slice(0, 90).map((g, i) => {
  const sale = i < 15;
  return { appid: g.id, name: g.name, capsule: g.header || `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${g.id}/header.jpg`, release: '', price: yen(sale ? g.fin : g.orig),
    disc: sale ? g.pct : 0, orig: sale ? yen(g.orig) : '', pnum: sale ? g.fin : g.orig, onum: g.orig, cur: 'JPY', pre: false, demo: false };
});
await page.evaluate((gs) => {
  window.initState(gs);
  gs.forEach((g, i) => { const s = window.state.scores[g.appid]; s.points = 2400 - i * 9; s.battles = 6; s.wins = 3; });
  window.state.totalBattles = 180;
  window.saveAndGoResult();
  window.scrollTo(0, 0);
}, games);
await wait(2500);
await shot('5-result');
// ☑ を3本
await page.evaluate((ids) => { ids.forEach((id) => window.toggleBuy(id, true)); window.renderBuySim(); }, [games[0].appid, games[2].appid, games[4].appid]);
await wait(600);
await shot('6-result-buy');
rects.total = await rectOf('#result-total');
rects.buyBar = await rectOf('#buy-sim');
await page.evaluate(() => { const el = document.querySelector('.buy-chk'); if (el) el.scrollIntoView({ block: 'center' }); });
await shot('7-buy-rows');
rects.rows = await rectOf('.buy-chk');
rects.buyBar7 = await rectOf('#buy-sim');
fs.writeFileSync(path.join(OUT, 'rects.json'), JSON.stringify(rects));
console.log(JSON.stringify(rects));
await browser.close();
