// Steam の値引き中のゲーム（売れている順）と、過去最安値・画像を集めて、1週間分の動画の中身を決める
// 使い方：promo/shorts で `node capture/deals.mjs` → data/deals-<日付>.json・src/week.json・public/games/*.jpg
// 価格は日本円（cc=jp）。過去最安値は自分の Worker 経由で IsThereAnyDeal から（キーは Worker の中だけ）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WORKER = 'https://steam-wishlist-api.swranker.workers.dev';
const CDN = 'https://shared.akamai.steamstatic.com/store_item_assets/';
const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

const getJson = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); };
const yen = (n) => '¥' + Math.round(n).toLocaleString('en-US');

// 1) 値引き中で売れている順（Steam の検索結果の HTML から、必要なところだけ取り出す）
const s = await getJson('https://store.steampowered.com/search/results/?specials=1&filter=topsellers&category1=998&infinite=1&cc=jp&l=japanese&count=100');
const seen = new Set();
const list = [];
for (const r of s.results_html.split('<a href=').slice(1)) {
  const id = (r.match(/data-ds-appid="(\d+)"/) || [])[1];
  if (!id || seen.has(id)) continue;
  seen.add(id);
  const name = (r.match(/<span class="title">([^<]*)/) || [])[1] || '';
  const fin = Number((r.match(/data-price-final="(\d+)"/) || [])[1] || 0) / 100;
  const orig = Number(((r.match(/discount_original_price">([^<]*)/) || [])[1] || '').replace(/[^\d]/g, ''));
  const review = ((r.match(/data-tooltip-html="([^&"]*)/) || [])[1] || '').trim();
  if (!fin || !orig || orig <= fin) continue;
  list.push({ id, name: name.replace(/&amp;/g, '&').replace(/™|®/g, '').trim(), fin, orig, pct: Math.round((1 - fin / orig) * 100), review, rank: list.length + 1 });
}
console.log('値引き中', list.length, '本');

// 2) 過去最安値（Steam での最安。その時の割引率と日付）
const ids = list.map((g) => g.id);
const low = (await getJson(`${WORKER}/pricelow?appids=${ids.join(',')}&cc=JP`)).lows || {};
// 3) 画像のファイル名（縦長のカプセルと、横長の背景）と、セールの終わる日時
const ij = { ids: ids.map((a) => ({ appid: Number(a) })), context: { language: 'japanese', country_code: 'JP' }, data_request: { include_assets: true, include_release: true, include_all_purchase_options: true } };
const gi = await getJson('https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=' + encodeURIComponent(JSON.stringify(ij)));
const assets = {};
for (const it of gi.response.store_items || []) assets[it.appid] = it;

for (const g of list) {
  const l = low[g.id];
  g.low = l && l.c === 'JPY' ? { p: l.p, cut: l.cut, ts: l.ts } : null;
  g.atLow = !!g.low && g.fin <= g.low.p;
  const bp = assets[g.id] && assets[g.id].best_purchase_option;
  const endTs = bp && bp.active_discounts && bp.active_discounts[0] && bp.active_discounts[0].discount_end_date;
  g.end = endTs ? new Date(endTs * 1000 + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ') : '';
  const a = assets[g.id] && assets[g.id].assets;
  if (a) {
    const f = (k) => a[k] ? CDN + a.asset_url_format.replace('${FILENAME}', a[k]) : '';
    g.capUrl = f('library_capsule_2x') || f('library_capsule');
    g.heroUrl = f('library_hero') || f('main_capsule');
    g.header = f('header');
  }
  const r = assets[g.id] && assets[g.id].release;
  g.year = r && r.steam_release_date ? new Date(r.steam_release_date * 1000).getFullYear() : null;
}

// 5) 中身を決める。同じゲームを別の動画で使い回さない
const used = new Set();
// 投稿する日の翌日の昼より前にセールが終わるゲームは使わない（見た人が買えないので）
let minEnd = '';
const ok = (g) => g.capUrl && g.heroUrl && !used.has(g.id) && g.name.length <= 28 && g.pct >= 40 && (!g.end || g.end > minEnd);
const take = (pred, n, sort) => {
  let pool = list.filter((g) => ok(g) && pred(g));
  if (sort) pool = pool.slice().sort(sort);
  const out = pool.slice(0, n);
  out.forEach((g) => used.add(g.id));
  // 足りないときは条件なしで埋める（4択が3本にならないように）
  if (out.length < n) for (const g of list.filter(ok).slice(0, n - out.length)) { used.add(g.id); out.push(g); }
  return out;
};
const byRank = null;
const bigFirst = (a) => a.slice().sort((x, y) => y.pct - x.pct); // 1本目にいちばん驚く値引き
const conds = [
  { title: ['過去最安値で', '¥1,000以下'], pred: (g) => g.atLow && g.fin <= 1000 && g.pct >= 50 },
  { title: ['いま', '80%OFF以上'], pred: (g) => g.pct >= 80 },
  { title: ['過去最安値で', '¥2,000以下'], pred: (g) => g.atLow && g.fin <= 2000 && g.pct >= 50 },
  { title: ['評価が高くて', '¥1,500以下'], pred: (g) => /圧倒的に好評|非常に好評/.test(g.review) && g.fin <= 1500 },
  { title: ['評価が高くて', '半額以下'], pred: (g) => /圧倒的に好評|非常に好評/.test(g.review) && g.pct >= 50 },
  { title: ['いま', '半額以下'], pred: (g) => g.pct >= 50 },
];
const condPick = (n) => {
  for (const c of conds) {
    const pool = list.filter((g) => ok(g) && c.pred(g));
    if (pool.length >= n) { const out = pool.slice(0, n); out.forEach((g) => used.add(g.id)); return { title: c.title, games: out }; }
  }
  return null;
};

// 投稿の予定（1日1本。TikTok とリールに同じものを出す）。引数で始める日を変えられる：node capture/deals.mjs 2026-12-04
const start = process.argv[2] || new Date(Date.now() + 33 * 3600e3).toISOString().slice(0, 10);
const day = (k) => new Date(Date.parse(start) + k * 86400e3).toISOString().slice(0, 10);
const plan = { A15: 0, D15: 1, C15: 2, B15: 3, D45: 4, A45: 5, C45: 6, B45: 7 }; // D は値段を使わないので、後半のデータは 12/8 ごろに取り直す
const at = (id) => { minEnd = day(plan[id] + 1) + ' 12:00'; };

const week = { date: today, post: Object.fromEntries(Object.entries(plan).map(([k, v]) => [k, day(v)])) };
at('A15'); week.A15 = { games: bigFirst(take((g) => g.pct >= 70, 5, byRank)) };
at('C15'); week.C15 = { rounds: [{ q: ['1本だけ', '買うなら？'], games: take((g) => g.pct >= 40, 4, byRank) }] };
at('B15'); week.B15 = condPick(5);
at('A45'); week.A45 = { games: bigFirst(take((g) => g.pct >= 50, 8, byRank)) };
at('C45'); week.C45 = { rounds: [
  { q: ['¥1,000以下なら', 'どれ？'], games: take((g) => g.fin <= 1000, 4) },
  { q: ['大作なら', 'どれ？'], games: take((g) => g.orig >= 4000, 4) },
  { q: ['最後に', '1本だけなら？'], games: take((g) => g.pct >= 60, 4) },
] };
at('B45'); week.B45 = condPick(8);

// 6) 使うゲームの画像だけ落とす
const dir = path.join(ROOT, 'public/games');
fs.mkdirSync(dir, { recursive: true });
const all = new Map();
for (const v of Object.values(week)) {
  if (!v || typeof v !== 'object') continue;
  for (const g of v.games || []) all.set(g.id, g);
  for (const r of v.rounds || []) for (const g of r.games) all.set(g.id, g);
}
for (const g of all.values()) {
  for (const [url, file] of [[g.capUrl, `${g.id}.jpg`], [g.heroUrl, `${g.id}_bg.jpg`]]) {
    const out = path.join(dir, file);
    if (fs.existsSync(out)) continue;
    const r = await fetch(url);
    if (r.ok) fs.writeFileSync(out, Buffer.from(await r.arrayBuffer()));
    else console.log('画像なし', g.id, url);
  }
}

// 動画に渡すのは必要な列だけ
const slim = (g) => ({ id: g.id, name: g.name, orig: yen(g.orig), fin: yen(g.fin), pct: g.pct, atLow: g.atLow, low: g.low ? yen(g.low.p) : '', review: g.review, end: g.end, year: g.year });
const out = { date: today, post: week.post };
for (const [k, v] of Object.entries(week)) {
  if (k === 'date' || k === 'post' || !v) continue;
  out[k] = { ...v, games: v.games && v.games.map(slim), rounds: v.rounds && v.rounds.map((r) => ({ q: r.q, games: r.games.map(slim) })) };
}
fs.mkdirSync(path.join(ROOT, 'data'), { recursive: true });
fs.writeFileSync(path.join(ROOT, `data/deals-${today}.json`), JSON.stringify(list, null, 1));
fs.writeFileSync(path.join(ROOT, 'src/week.json'), JSON.stringify(out, null, 1));
for (const [k, v] of Object.entries(out)) {
  if (k === 'date' || k === 'post') continue;
  const gs = v.games || v.rounds.flatMap((r) => r.games);
  console.log(k, week.post[k], (v.title || []).join(''), gs.map((g) => `${g.name} ${g.pct}% ${g.fin}${g.atLow ? '★' : ''} 〜${g.end.slice(5, 10)}`).join(' / '));
}
