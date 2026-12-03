// 縦長動画を書き出す
// node capture/render.mjs A15 B15 …        → ../縦長動画/<日付>_A15.mp4 など
// node capture/render.mjs A15 0 40 100 …   → 見本のコマだけ capture/tmp/A15-<コマ>.png に（縮小）
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { bundle } from '@remotion/bundler';
import { openBrowser, renderMedia, renderStill, selectComposition } from '@remotion/renderer';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Edge は裏での起動（headless）ができなくなったので Chrome を使う
const CHROME = 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe';
const week = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/week.json'), 'utf8'));
const serveUrl = await bundle({ entryPoint: path.join(ROOT, 'src/index.ts'), publicDir: path.join(ROOT, 'public') });
const browser = await openBrowser('chrome', { browserExecutable: CHROME });
const common = { serveUrl, puppeteerInstance: browser, browserExecutable: CHROME };
const args = process.argv.slice(2);
const frames = args.filter((a) => /^[0-9]+$/.test(a)).map(Number);
for (const id of args.filter((a) => /^[A-D](15|45)$/.test(a))) {
  const composition = await selectComposition({ ...common, id });
  if (frames.length) {
    fs.mkdirSync(path.join(ROOT, 'capture/tmp'), { recursive: true });
    for (const frame of frames.filter((f) => f < composition.durationInFrames)) {
      const output = path.join(ROOT, `capture/tmp/${id}-${frame}.png`);
      await renderStill({ ...common, composition, output, frame, imageFormat: 'png', scale: 0.4 });
      console.log('wrote', output);
    }
  } else {
    const dir = path.resolve(ROOT, '../縦長動画');
    fs.mkdirSync(dir, { recursive: true });
    const output = path.join(dir, `${(week.post && week.post[id]) || week.date}_${id}.mp4`);
    await renderMedia({ ...common, composition, codec: 'h264', outputLocation: output });
    console.log('wrote', output, (composition.durationInFrames / 30).toFixed(1) + '秒');
  }
}
await browser.close({ silent: true });
