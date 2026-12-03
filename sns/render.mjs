// HTML の絵を JPEG にする（Chrome を画面なしで動かす）
// GitHub Actions では入っている Chrome（channel: chrome）、手元では Edge（channel: msedge）を使う。ブラウザはダウンロードしない
import { chromium } from 'playwright-core';
import { W, H } from './slides.mjs';

export async function renderAll(htmls, channel = process.env.SNS_BROWSER || 'chrome') {
  const browser = await chromium.launch({ channel, args: ['--font-render-hinting=none'] });
  try {
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    const out = [];
    for (const html of htmls) {
      await page.setContent(html, { waitUntil: 'networkidle', timeout: 90000 });
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map((im) => (im.complete ? 0 : new Promise((r) => { im.onload = im.onerror = r; }))));
        if (window.fit) window.fit();
      });
      const bad = await page.evaluate(() => [...document.images].filter((im) => !im.naturalWidth).length);
      if (bad) console.warn(`  画像が ${bad} 枚読めませんでした`);
      out.push(await page.screenshot({ type: 'jpeg', quality: 90 }));
    }
    return out;
  } finally {
    await browser.close();
  }
}
