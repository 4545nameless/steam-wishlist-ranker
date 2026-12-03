// Steam の値引き中のゲーム（売れている順）を読む・日本時間の計算
// 取り方は promo/shorts/capture/deals.mjs と同じ（Steam の検索結果・GetItems はキー不要。過去最安値は自分の Worker 経由で IsThereAnyDeal）
export const API = process.env.SWR_API || 'https://steam-wishlist-api.swranker.workers.dev';
export const SITE = 'steam-wishlist-ranker.pages.dev';
export const WD = '日月火水木金土';
const JST = 9 * 3600e3;
const CDN = 'https://shared.akamai.steamstatic.com/store_item_assets/';
const UA = { 'User-Agent': 'SteamWishlistRankerSNS/1.0 (+https://' + SITE + ')' };

export function jst(ms) {
  const d = new Date(ms + JST);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), wd: d.getUTCDay(), h: d.getUTCHours(), mi: d.getUTCMinutes() };
}
export function md(ms) { const t = jst(ms); return t.m + '/' + t.d; }
export function mdw(ms) { const t = jst(ms); return t.m + '/' + t.d + '（' + WD[t.wd] + '）'; }
export function mdh(ms) { const t = jst(ms); return t.m + '/' + t.d + ' ' + t.h + ':' + String(t.mi).padStart(2, '0'); }
export function dayStart(ms) { const t = jst(ms); return Date.UTC(t.y, t.m - 1, t.d) - JST; }
export function ymd(ms) { const t = jst(ms); return t.y + String(t.m).padStart(2, '0') + String(t.d).padStart(2, '0'); }
export const yen = (n) => '¥' + Math.round(n).toLocaleString('en-US');

// Steam の大きなセール（日本時間。始まりは 3:00）。分かったら足す
export const SALES = [
  { name: 'ウィンターセール', from: Date.parse('2026-12-18T03:00:00+09:00'), to: Date.parse('2027-01-05T03:00:00+09:00') },
];

async function getJSON(url) {
  const res = await fetch(url, { headers: UA });
  if (!res.ok) throw new Error(url.split('?')[0] + ' を読めませんでした（' + res.status + '）');
  return res.json();
}

// 値引き中で売れている順の100本 → { now, games: [{ id, name, fin, orig, pct, review, rank, low, atLow, end(ms), cap, hero, header, year }] }
export async function loadContext(now = Date.now()) {
  const s = await getJSON('https://store.steampowered.com/search/results/?specials=1&filter=topsellers&category1=998&infinite=1&cc=jp&l=japanese&count=100');
  const html = s.results_html || '';
  // 日本円で返っているか（GitHub Actions はアメリカから読むので念のため）
  if (!/¥/.test(html)) throw new Error('Steam の値段が日本円ではありませんでした');
  const seen = new Set();
  const list = [];
  for (const r of html.split('<a href=').slice(1)) {
    const id = (r.match(/data-ds-appid="(\d+)"/) || [])[1];
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const name = (r.match(/<span class="title">([^<]*)/) || [])[1] || '';
    const fin = Number((r.match(/data-price-final="(\d+)"/) || [])[1] || 0) / 100;
    const orig = Number(((r.match(/discount_original_price">([^<]*)/) || [])[1] || '').replace(/[^\d]/g, ''));
    const review = ((r.match(/data-tooltip-html="([^&"]*)/) || [])[1] || '').trim();
    if (!fin || !orig || orig <= fin) continue;
    list.push({ id, name: name.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/™|®/g, '').trim(), fin, orig, pct: Math.round((1 - fin / orig) * 100), review, rank: list.length + 1 });
  }
  if (list.length < 20) throw new Error('値引き中のゲームが少なすぎます（' + list.length + '本）');
  const ids = list.map((g) => g.id);
  let low = {};
  try { low = (await getJSON(`${API}/pricelow?appids=${ids.join(',')}&cc=JP`)).lows || {}; } catch (e) { console.warn('過去最安値: ' + e.message); }
  const ij = { ids: ids.map((a) => ({ appid: Number(a) })), context: { language: 'japanese', country_code: 'JP' }, data_request: { include_assets: true, include_release: true, include_all_purchase_options: true } };
  const assets = {};
  try {
    const gi = await getJSON('https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=' + encodeURIComponent(JSON.stringify(ij)));
    for (const it of gi.response.store_items || []) assets[it.appid] = it;
  } catch (e) { console.warn('画像: ' + e.message); }
  for (const g of list) {
    const l = low[g.id];
    g.low = l && l.c === 'JPY' ? { p: l.p, cut: l.cut, ts: l.ts } : null;
    g.atLow = !!g.low && g.fin <= g.low.p;
    const it = assets[g.id] || {};
    const bp = it.best_purchase_option;
    const endTs = bp && bp.active_discounts && bp.active_discounts[0] && bp.active_discounts[0].discount_end_date;
    g.end = endTs ? endTs * 1000 : 0;
    const a = it.assets;
    const f = (k) => (a && a[k] ? CDN + a.asset_url_format.replace('${FILENAME}', a[k]) : '');
    g.cap = f('library_capsule_2x') || f('library_capsule');
    g.hero = f('library_hero') || f('main_capsule');
    g.header = f('header') || `https://cdn.akamai.steamstatic.com/steam/apps/${g.id}/header.jpg`;
    const rel = it.release;
    g.year = rel && rel.steam_release_date ? new Date(rel.steam_release_date * 1000).getFullYear() : null;
  }
  return { now, games: list };
}
