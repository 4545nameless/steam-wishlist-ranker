// 投稿の1枚ずつの絵（HTML）。1080×1350（インスタの縦長 4:5）
// 見た目の決まり（メモ promo-visual-style）: 極太の文字・1行は短く・縁取りと影だけ・最初の1枚で問いか答えを見せる
// 文字の【】は強調（黄色）、\n は改行
import { SITE } from './data.mjs';

export const W = 1080, H = 1350;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const rich = (s) => esc(s).replace(/【/g, '<em>').replace(/】/g, '</em>').replace(/\n/g, '<br>');

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Dela+Gothic+One&family=Noto+Sans+JP:wght@500;700;900&display=block');
*{box-sizing:border-box;margin:0;padding:0}
:root{--bg:#121a24;--fg:#fff;--sub:#93a7b8;--line:#253447;--acc:#ffc21a;--bar:#3a4d63;--off:#a4d007;--low:#66c0f4}
html,body{width:${W}px;height:${H}px;background:var(--bg);color:var(--fg);font-family:'Noto Sans JP',sans-serif;overflow:hidden}
.s{position:relative;width:${W}px;height:${H}px;padding:88px 80px 112px;display:flex;flex-direction:column;overflow:hidden}
em{font-style:normal;color:var(--acc)}
.dg{font-family:'Dela Gothic One','Noto Sans JP',sans-serif;font-weight:400}
.kick{font-weight:900;font-size:40px;color:var(--acc);letter-spacing:.06em;margin-bottom:28px}
.ttl{font-family:'Dela Gothic One','Noto Sans JP',sans-serif;font-size:76px;line-height:1.2;margin-bottom:44px;text-shadow:0 4px 0 #000}
.fit{flex:1 1 auto;min-height:0;overflow:hidden}
.foot{position:absolute;left:80px;right:80px;bottom:40px;display:flex;justify-content:space-between;font-size:26px;font-weight:700;color:var(--sub)}
/* 表紙 */
.cover{justify-content:center}
.cover .big{font-family:'Dela Gothic One','Noto Sans JP',sans-serif;font-size:124px;line-height:1.22;text-shadow:0 6px 0 #000,0 0 24px rgba(0,0,0,.6)}
.cover .subl{margin-top:44px;font-weight:900;font-size:46px;color:var(--sub);line-height:1.4}
.cover .hint{position:absolute;right:80px;bottom:110px;font-weight:900;font-size:40px;color:var(--fg);background:#000;border:4px solid var(--fg);border-radius:60px;padding:14px 36px}
.bgp{position:absolute;inset:-20px;display:grid;grid-template-columns:repeat(4,1fr);gap:10px;opacity:.42;filter:saturate(.9)}
.bgp img{width:100%;height:100%;object-fit:cover;border-radius:10px}
.bgshade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(18,26,36,.55),rgba(18,26,36,.86) 55%,rgba(18,26,36,.96))}
.cover>.in{position:relative}
/* ランキング（横棒） */
.rows{display:flex;flex-direction:column;gap:30px}
.row .lb{display:flex;justify-content:space-between;align-items:baseline;font-weight:900;font-size:48px;line-height:1.25;margin-bottom:12px}
.row .lb b{font-family:'Dela Gothic One','Noto Sans JP',sans-serif;font-weight:400;font-size:56px}
.row .lb small{font-size:34px;color:var(--sub);margin-left:14px}
.row .bar{height:30px;border-radius:15px;background:var(--line)}
.row .bar i{display:block;height:100%;border-radius:15px;background:var(--bar)}
.row.hi .bar i{background:var(--acc)}
.row.hi .lb span{color:var(--acc)}
/* 一覧 */
.groups{font-size:40px;line-height:1.38}
.groups .g{break-inside:avoid;margin-bottom:.75em}
.groups .gh{font-family:'Dela Gothic One','Noto Sans JP',sans-serif;color:var(--acc);font-size:1.05em;margin-bottom:.15em}
.groups .it{font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.groups .it small{font-weight:700;color:var(--sub);font-size:.72em;margin-left:.4em}
.groups.c2{column-count:2;column-gap:56px;column-fill:balance}
/* ポスター */
.pg{display:grid;gap:28px;flex:1 1 auto;min-height:0}
.pg.n4{grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-rows:minmax(0,1fr) minmax(0,1fr)}
.pg .p{position:relative;display:flex;flex-direction:column;min-height:0}
.pg .im{flex:1 1 auto;min-height:0;border-radius:18px;overflow:hidden;background:var(--line)}
.pg .im img{width:100%;height:100%;object-fit:cover}
.pg .n{position:absolute;left:-10px;top:-14px;font-family:'Dela Gothic One',sans-serif;font-size:110px;line-height:1;color:var(--acc);text-shadow:0 5px 0 #000,0 0 18px #000}
.pg .t{flex:none;margin-top:12px;font-weight:900;font-size:34px;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pg .ps{flex:none;font-weight:900;font-size:32px;color:var(--off)}
/* 値引きの一覧（Steam のヘッダー画像・定価・値段・値引き率） */
.dl{display:flex;flex-direction:column;gap:26px}
.dr{display:flex;align-items:center;gap:30px}
.dr .hi{flex:none;width:330px;height:154px;border-radius:12px;overflow:hidden;background:var(--line)}
.dr .hi img{width:100%;height:100%;object-fit:cover}
.dr .tx{flex:1 1 auto;min-width:0}
.dr .nm{font-weight:900;font-size:40px;line-height:1.25;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.dr .pr{margin-top:8px;display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 18px;font-weight:900;white-space:nowrap}
.dr .pr s{font-size:28px;color:var(--sub)}
.dr .pr b{font-family:'Dela Gothic One',sans-serif;font-weight:400;font-size:48px}
.dr .pr i{font-style:normal;font-size:30px;background:var(--off);color:#10180a;border-radius:8px;padding:2px 12px}
.dr .pr u{text-decoration:none;font-size:26px;color:var(--low);border:3px solid var(--low);border-radius:8px;padding:0 10px}
.dr .nt{margin-top:6px;font-weight:700;font-size:28px;color:var(--acc)}
/* 数字 */
.fact{justify-content:center}
.fact .num.sm{font-size:190px}
.fact .num.xs{font-size:150px}
.fact .num{font-family:'Dela Gothic One',sans-serif;font-size:300px;line-height:1;color:var(--acc);text-shadow:0 8px 0 #000}
.fact .num small{font-size:110px;color:var(--fg);margin-left:12px}
.fact .lines{margin-top:52px;font-weight:900;font-size:52px;line-height:1.45}
.fact .lines div+div{margin-top:10px}
.fact .lines .sub{color:var(--sub);font-size:40px}
/* 問いかけ */
.qs .opts{display:flex;flex-direction:column;gap:30px;margin-top:20px}
.qs .op{display:flex;align-items:center;gap:36px;border:5px solid var(--fg);border-radius:28px;padding:26px 40px;font-weight:900;font-size:60px}
.qs .op b{font-family:'Dela Gothic One',sans-serif;font-weight:400;color:var(--acc);font-size:76px;min-width:1.2em;text-align:center}
.qs .ask{margin-top:auto;font-weight:900;font-size:46px;color:var(--sub);padding-bottom:40px}
/* 最後の1枚 */
.end{justify-content:center;align-items:flex-start}
.end .lead{font-family:'Dela Gothic One',sans-serif;font-size:96px;line-height:1.25;text-shadow:0 6px 0 #000}
.end .app{display:flex;align-items:center;gap:32px;margin-top:70px}
.end .app img{width:150px;height:150px;border-radius:34px}
.end .app .nm.sm{font-size:64px;line-height:1.15}
.end .app .nm{font-family:'Dela Gothic One',sans-serif;font-size:96px}
.end .pts{margin-top:56px;font-weight:900;font-size:48px;line-height:1.6}
.end .url{margin-top:56px;font-weight:900;font-size:44px;background:var(--fg);color:#000;border-radius:20px;padding:18px 34px}
`;

// 文字が箱からあふれたら小さくする（フォントが読み込まれてから呼ぶ）
const FIT_JS = `
window.fit = function () {
  document.querySelectorAll('[data-fit]').forEach(function (box) {
    var el = box.querySelector('[data-fs]') || box, fs = parseFloat(getComputedStyle(el).fontSize), min = +box.getAttribute('data-fit') || 20;
    var maxh = +box.getAttribute('data-maxh') || 0;
    // data-maxh があれば高さそのものを比べる（太い書体は行の箱から少しはみ出すので scrollHeight では比べない）
    var over = maxh ? function () { return box.offsetHeight > maxh; }
      : function () { return box.scrollHeight > box.clientHeight + 1 || box.scrollWidth > box.clientWidth + 1; };
    while (over() && fs > min) { fs -= 2; el.style.fontSize = fs + 'px'; }
    // 字の大きさを px で決めている一覧（値引きの一覧）は、全体を縮めて収める
    var zm = box.querySelector('[data-zoom]'), z = 1;
    while (zm && over() && z > 0.7) { z -= 0.03; zm.style.zoom = z; }
  });
};`;

function page(body, cls, foot) {
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><style>${CSS}</style></head><body>` +
    `<div class="s ${cls}">${body}${foot ? `<div class="foot"><span>${esc(foot.src || '')}</span><span>${foot.no || ''}</span></div>` : ''}</div>` +
    `<script>${FIT_JS}</script></body></html>`;
}

// 表紙の文字の大きさ：いちばん長い行が幅に入るように（最大124px）
function coverSize(s) {
  // Dela Gothic One は英数字も幅が広いので 0.78 で数える。ゲーム名のような長い行（10字ぶん超）は折り返してよいことにする
  const w = Math.max(...String(s).replace(/[【】]/g, '').split('\n').map((l) => Math.min(10, [...l].reduce((a, c) => a + (/[\x20-\x7e]/.test(c) ? 0.78 : 1), 0))));
  return Math.max(64, Math.min(124, Math.floor(830 / Math.max(1, w))));
}

// 表紙。v.cover: 'q'（問い）| 'a'（答え）。v.visual: 'text' | 'poster'
export function cover(sp, v, foot) {
  const main = v.cover === 'a' && sp.a ? sp.a : sp.q;
  const hint = sp.hint || (v.cover === 'a' && sp.a ? 'くわしくは次へ →' : '答えは次へ →');
  // subA は答えの表紙のときだけ（問いの表紙に答えを出さない）
  const sub = v.cover === 'a' && sp.a && sp.subA ? sp.subA : sp.sub;
  const bg = v.visual === 'poster' && sp.posters && sp.posters.length >= 4
    ? `<div class="bgp">${sp.posters.slice(0, 16).map((u) => `<img src="${esc(u)}" alt="">`).join('')}</div><div class="bgshade"></div>` : '';
  return page(`${bg}<div class="in">${sp.kicker ? `<div class="kick">${esc(sp.kicker)}</div>` : ''}` +
    `<div class="big" data-fit="60" data-maxh="760" style="font-size:${coverSize(main)}px">${rich(main)}</div>` +
    `${sub ? `<div class="subl">${rich(sub)}</div>` : ''}</div>` +
    `${sp.noHint ? '' : `<div class="hint">${hint}</div>`}`, 'cover', foot);
}

// 横棒のランキング。rows: [{ label, value, text, note }]。hi: 強調する行の番号（既定 0）
export function rank(sp, foot) {
  const max = Math.max(1, ...sp.rows.map((r) => r.value));
  const hi = sp.hi == null ? [0] : [].concat(sp.hi);
  return page(`${sp.kicker ? `<div class="kick">${esc(sp.kicker)}</div>` : ''}<div class="ttl">${rich(sp.title)}</div>` +
    `<div class="fit" data-fit="24"><div class="rows" data-fs>` + sp.rows.map((r, i) =>
      `<div class="row${hi.indexOf(i) >= 0 ? ' hi' : ''}"><div class="lb"><span>${esc(r.label)}</span><span><b>${esc(r.text)}</b>${r.note ? `<small>${esc(r.note)}</small>` : ''}</span></div>` +
      `<div class="bar"><i style="width:${Math.max(2, r.value / max * 100).toFixed(1)}%"></i></div></div>`).join('') +
    `</div></div>`, 'rank', foot);
}

// 見出しつきの一覧。groups: [{ head, items: [文字 | { t, s }] }]
export function list(sp, foot) {
  const n = sp.groups.reduce((a, g) => a + g.items.length + 1, 0);
  return page(`${sp.kicker ? `<div class="kick">${esc(sp.kicker)}</div>` : ''}<div class="ttl">${rich(sp.title)}</div>` +
    `<div class="fit" data-fit="22"><div class="groups${n > 26 ? ' c2' : ''}" data-fs style="font-size:${n > 26 ? 32 : n <= 10 ? 52 : 42}px">` + sp.groups.map((g) =>
      `<div class="g">${g.head ? `<div class="gh">${esc(g.head)}</div>` : ''}` + g.items.map((it) =>
        typeof it === 'string' ? `<div class="it">${esc(it)}</div>` : `<div class="it">${esc(it.t)}${it.s ? `<small>${esc(it.s)}</small>` : ''}</div>`).join('') + `</div>`).join('') +
    `</div></div>`, 'list', foot);
}

// ポスター4枚（番号つき）。items: [{ n, title, img }]
export function posters(sp, foot) {
  return page(`<div class="ttl" style="margin-bottom:40px">${rich(sp.title)}</div><div class="pg n4">` + sp.items.slice(0, 4).map((it) =>
    `<div class="p"><div class="im">${it.img ? `<img src="${esc(it.img)}" alt="">` : ''}</div><div class="n">${esc(it.n)}</div><div class="t">${esc(it.title)}</div>${it.sub ? `<div class="ps">${esc(it.sub)}</div>` : ''}</div>`).join('') +
    `</div>`, 'pst', foot);
}

// 大きな数字1つ
export function fact(sp, foot) {
  return page(`${sp.kicker ? `<div class="kick">${esc(sp.kicker)}</div>` : ''}<div class="num${String(sp.num).length > 5 ? ' xs' : String(sp.num).length > 3 ? ' sm' : ''}">${esc(sp.num)}<small>${esc(sp.unit || '')}</small></div>` +
    `<div class="lines">${(sp.lines || []).map((l) => `<div${l.sub ? ' class="sub"' : ''}>${rich(l.t || l)}</div>`).join('')}</div>`, 'fact', foot);
}

// 問いかけ（番号で答える）。options: [{ k, t }]
export function question(sp, foot) {
  return page(`<div class="ttl">${rich(sp.q)}</div><div class="opts">` + sp.options.map((o) =>
    `<div class="op"><b>${esc(o.k)}</b><span>${esc(o.t)}</span></div>`).join('') +
    `</div><div class="ask">${rich(sp.ask || 'コメントで番号を教えて')}</div>`, 'qs', foot);
}

// 最後の1枚（Steam Wishlist Ranker の案内）
export function end(sp, foot) {
  return page(`<div class="lead">${rich(sp.lead || 'ウィッシュリストを\n【買う順】に並べる')}</div>` +
    `<div class="app"><img src="https://${SITE}/logo/logo-512.png" alt=""><span class="nm sm">Steam Wishlist<br>Ranker</span></div>` +
    `<div class="pts">全部買うといくらかも分かる<br>無料・登録なし（非公式）</div>` +
    `<div class="url">プロフィールのリンクから</div>`, 'end', foot);
}

// 値引きの一覧（5本まで）。rows: [{ img, name, orig, fin, pct, low, note }]
export function deals(sp, foot) {
  return page(`${sp.kicker ? `<div class="kick">${esc(sp.kicker)}</div>` : ''}<div class="ttl">${rich(sp.title)}</div>` +
    `<div class="fit" data-fit="20"><div class="dl" data-zoom>` + sp.rows.map((r) =>
      `<div class="dr"><div class="hi">${r.img ? `<img src="${esc(r.img)}" alt="">` : ''}</div><div class="tx"><div class="nm">${esc(r.name)}</div>` +
      `<div class="pr"><s>${esc(r.orig)}</s><b>${esc(r.fin)}</b><i>-${r.pct}%</i>${r.low ? '<u>過去最安値</u>' : ''}</div>` +
      `${r.note ? `<div class="nt">${esc(r.note)}</div>` : ''}</div></div>`).join('') +
    `</div></div>`, 'deals', foot);
}

export const KINDS = { cover, rank, list, posters, fact, question, end, deals };
