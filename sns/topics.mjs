// 投稿のネタ。どれも Steam の値引き中の売れ筋100本だけから作る（AI は使わない）
// make(ctx) は、出せないとき（データが足りない・時期が違う）は null を返す。
// 返すもの: { title, cover: { kicker, q, a, sub, subA, posters }, slides: [{ kind, ...中身 }], caption: { lines, ask } }
//   cover.q は問いの表紙、cover.a は答えの表紙（AB テストの「1枚目」）
//   cat: 'buzz'（バズ狙い・ツールの紹介なし）| 'info'（役に立つ情報）
import { md, mdh, ymd, yen, SALES } from './data.mjs';

const DAY = 86400e3;

// 日付で決まる乱数（同じ日に作り直しても同じ結果）
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function shuffle(arr, r) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const GOOD = /圧倒的に好評|非常に好評/;

// 見た人が買えるゲーム（投稿の翌日まではセールが続く・名前が長すぎない・画像がある）
function usable(ctx, g) { return g.header && g.name.length <= 40 && (!g.end || g.end > ctx.now + DAY); }
function pool(ctx) { return ctx.games.filter((g) => usable(ctx, g)); }
// 1行ぶんのゲーム（絵の deals 型）
function row(g, note) {
  return { img: g.header, name: g.name, orig: yen(g.orig), fin: yen(g.fin), pct: g.pct, low: g.atLow, note: note || '' };
}
// 5本ずつの絵に分ける
function dealSlides(title, games, note, kicker) {
  const out = [];
  const per = note ? 4 : 5; // 終わる日の行がある一覧は4本ずつ
  for (let i = 0; i < games.length && out.length < 3; i += per) {
    out.push({ kind: 'deals', kicker: i ? '' : kicker, title: i ? title + '（つづき）' : title, rows: games.slice(i, i + per).map((g) => row(g, note ? note(g) : '')) });
  }
  return out;
}
const priceLine = (g) => `${g.name} ${yen(g.fin)}（-${g.pct}%）${g.atLow ? ' 過去最安値' : ''}`;

// ---- バズ狙い ----

// 1本だけ買うなら？（4択）
function pick1(ctx) {
  const r = rng(+ymd(ctx.now) * 7 + 1);
  const gs = shuffle(pool(ctx).filter((g) => g.cap && g.rank <= 40 && g.pct >= 40), r).slice(0, 4);
  if (gs.length < 4) return null;
  return {
    title: '1本だけ買うなら',
    cover: { kicker: 'Steamセール', q: 'Steamセールで\n【1本だけ】\n買うなら？', posters: gs.map((g) => g.cap) },
    slides: [{ kind: 'posters', title: '1〜4の【番号】で答えて', items: gs.map((g, i) => ({ n: String(i + 1), title: g.name, sub: `${yen(g.fin)}（-${g.pct}%）`, img: g.cap })) }],
    caption: { lines: gs.map((g, i) => `${i + 1}. ${priceLine(g)}`), ask: 'コメントで番号を教えて' },
  };
}

// 条件つきの◯選（¥1,000以下・80%OFF以上 など。その日に5本そろう最初の条件）
const CONDS = [
  { k: '過去最安値で ¥1,000以下', q: 'いま【過去最安値】で\n¥1,000以下の\n人気作は？', pred: (g) => g.atLow && g.fin <= 1000 && g.pct >= 50 },
  { k: '¥500以下', q: 'Steamで今\n【¥500以下】の\n人気作は？', pred: (g) => g.fin <= 500 },
  { k: '80%OFF以上', q: 'Steamで今\n【80%OFF以上】の\n人気作は？', pred: (g) => g.pct >= 80 },
  { k: '評価が高くて ¥1,500以下', q: '評価が高くて\n【¥1,500以下】の\nSteamゲームは？', pred: (g) => GOOD.test(g.review) && g.fin <= 1500 },
  { k: '¥1,000以下', q: 'Steamで今\n【¥1,000以下】の\n人気作は？', pred: (g) => g.fin <= 1000 },
  { k: '半額以下', q: 'Steamで今\n【半額以下】の\n人気作は？', pred: (g) => g.pct >= 50 },
];
function cond(ctx) {
  const start = Math.floor(ctx.now / DAY) % 3; // 毎回同じ条件にならないよう、始める位置を日でずらす
  const order = CONDS.slice(start).concat(CONDS.slice(0, start));
  for (const c of order) {
    const gs = pool(ctx).filter(c.pred).slice(0, 8);
    if (gs.length < 5) continue;
    const top = gs.slice().sort((a, b) => a.fin - b.fin)[0];
    return {
      title: c.k + 'の' + gs.length + '本',
      cover: { kicker: 'Steamセール', q: c.q, a: `【${top.name}】が\nいま【${yen(top.fin)}】`, subA: `ほか${gs.length - 1}本も${c.k}`, posters: gs.filter((g) => g.cap).map((g) => g.cap) },
      // 「¥1,000以 / 下の5本」のように切れないよう、2つの条件は2行に分ける
      slides: dealSlides(`${c.k.replace(' ', '\n')}の【${gs.length}本】`, gs),
      caption: { lines: gs.map(priceLine), ask: 'どれ買う？ 持ってるのがあったら教えて' },
    };
  }
  return null;
}

// いま過去最安値の本数
function low(ctx) {
  const all = ctx.games.filter((g) => g.low);
  if (all.length < 30) return null; // 過去最安値が取れていない日は出さない
  // 出たばかりで少しだけ安いゲームも「過去最安値」になるので、30%OFF 以上だけ数える
  const gs = pool(ctx).filter((g) => g.atLow && g.pct >= 30);
  if (gs.length < 3) return null;
  return {
    title: '過去最安値の' + gs.length + '本',
    cover: { kicker: 'Steamセール', q: `Steamの売れ筋\n${ctx.games.length}本のうち\n【過去最安値】は\n何本？`, a: `売れ筋${ctx.games.length}本のうち\n【${gs.length}本】が\n過去最安値`, subA: '30%OFF 以上のもの', posters: gs.filter((g) => g.cap).map((g) => g.cap) },
    slides: [
      { kind: 'fact', kicker: '値引き中の売れ筋' + ctx.games.length + '本のうち', num: String(gs.length), unit: '本', lines: [{ t: 'が【過去最安値】で30%OFF以上' }, { t: 'Steam での最安値（IsThereAnyDeal 調べ）', sub: 1 }] },
      ...dealSlides('いま【過去最安値】', gs.slice(0, 10)),
    ],
    caption: { lines: gs.slice(0, 10).map(priceLine), ask: '待ってたゲームはあった？' },
  };
}

// 売れ筋10本を全部買うと
function total(ctx) {
  const gs = pool(ctx).slice(0, 10);
  if (gs.length < 10) return null;
  const fin = gs.reduce((a, g) => a + g.fin, 0), orig = gs.reduce((a, g) => a + g.orig, 0);
  return {
    title: '売れ筋10本の合計',
    cover: { kicker: 'Steamセール', q: '売れ筋のセール\n10本全部で\n【いくら】？', a: `売れ筋10本\n全部買っても\n【${yen(fin)}】`, subA: `定価なら ${yen(orig)}`, posters: gs.filter((g) => g.cap).map((g) => g.cap) },
    slides: [
      ...dealSlides('売れ筋の【10本】', gs),
      { kind: 'fact', kicker: '10本 全部買うと', num: yen(fin), unit: '', lines: [{ t: `定価より【${yen(orig - fin)}】安い` }, { t: `定価の合計 ${yen(orig)}`, sub: 1 }] },
    ],
    caption: { lines: [`10本の合計 ${yen(fin)}（定価なら ${yen(orig)}）`, ''].concat(gs.map(priceLine)), ask: 'このうち何本持ってる？' },
  };
}

// ---- 役に立つ情報 ----

// 値引きが大きい人気作（値下げ速報）
function top(ctx) {
  const gs = pool(ctx).filter((g) => g.rank <= 60).sort((a, b) => b.pct - a.pct || a.rank - b.rank).slice(0, 10);
  if (gs.length < 5 || gs[0].pct < 50) return null;
  return {
    title: '値引きが大きい人気作',
    cover: { kicker: 'Steam 値下げ速報', q: 'いま値引きが\nいちばん大きい\n【人気作】は？', a: `【${gs[0].name}】が\n【${gs[0].pct}%OFF】`, subA: `${yen(gs[0].orig)} → ${yen(gs[0].fin)}`, posters: gs.filter((g) => g.cap).map((g) => g.cap) },
    slides: dealSlides('値引きが大きい【人気作】', gs),
    caption: { lines: gs.map(priceLine), ask: '気になるのはどれ？' },
  };
}

// もうすぐ終わるセール
function ending(ctx) {
  const gs = ctx.games.filter((g) => g.header && g.name.length <= 40 && g.end && g.end > ctx.now + 6 * 3600e3 && g.end < ctx.now + 4 * DAY)
    .sort((a, b) => a.rank - b.rank).slice(0, 10);
  if (gs.length < 4) return null;
  gs.sort((a, b) => a.end - b.end);
  return {
    title: 'もうすぐ終わるセール',
    cover: { kicker: 'Steam セールの終わり', q: 'もうすぐ終わる\n【Steamセール】', a: `【${gs[0].name}】の\nセールは【${md(gs[0].end)}】まで`, posters: gs.filter((g) => g.cap).map((g) => g.cap) },
    slides: dealSlides('もうすぐ【終わる】', gs.slice(0, 8), (g) => mdh(g.end) + ' まで'),
    caption: { lines: gs.map((g) => `${priceLine(g)} ${mdh(g.end)}まで`), ask: '買い逃したくないのはどれ？' },
  };
}

// 大きなセールまであと◯日・残り◯日
function salecal(ctx) {
  const s = SALES.find((x) => x.to > ctx.now && x.from - ctx.now < 21 * DAY);
  if (!s) return null;
  const before = ctx.now < s.from;
  const days = Math.ceil(((before ? s.from : s.to) - ctx.now) / DAY);
  const span = `${md(s.from)} 3:00 〜 ${md(s.to)} 3:00`;
  const sp = before
    ? { kind: 'list', title: 'セールの【前に】やること', groups: [{ items: ['ウィッシュリストに入れる', '欲しい順に並べる', '全部でいくらか見ておく', 'Steam の通知をオンにする'] }] }
    : { kind: 'list', title: 'セール中の【売れ筋】', groups: [{ items: pool(ctx).slice(0, 8).map((g) => ({ t: g.name, s: `${yen(g.fin)} -${g.pct}%` })) }] };
  return {
    title: s.name + (before ? 'まで' : 'の残り'),
    cover: { kicker: 'Steam ' + s.name, q: before ? `Steam\n【${s.name}】\nいつから？` : `Steam\n【${s.name}】\nいつまで？`, a: before ? `${s.name}\nまで\nあと【${days}日】` : `${s.name}\n残り【${days}日】`, sub: span },
    slides: [
      { kind: 'fact', kicker: s.name + (before ? 'まで' : 'の終わりまで'), num: String(days), unit: '日', lines: [{ t: span }, { t: '日本時間', sub: 1 }] },
      sp,
    ],
    caption: { lines: [`${s.name}：${span}（日本時間）`], ask: before ? 'セールで何を買う予定？' : 'もう何か買った？' },
  };
}

export const TOPICS = {
  pick1: { cat: 'buzz', make: pick1 },
  cond: { cat: 'buzz', make: cond },
  low: { cat: 'buzz', make: low },
  total: { cat: 'buzz', make: total },
  top: { cat: 'info', make: top },
  ending: { cat: 'info', make: ending },
  salecal: { cat: 'info', make: salecal },
};

// 表紙の後ろに並べる絵（売れ筋の縦長の画像）
export function postersFor(ctx, n = 16) { return ctx.games.filter((g) => g.cap).slice(0, n).map((g) => g.cap); }

// その日のセールのタグ（セール中だけ）
export function saleTag(now) { const s = SALES.find((x) => x.from <= now && now < x.to); return s ? '#steam' + s.name : ''; }
