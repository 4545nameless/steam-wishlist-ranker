// Steam Wishlist Ranker のインスタ自動投稿（GitHub Actions が週3回動かす。アニバコの sns/run.mjs が元）
//   node run.mjs                     Actions 用。設定のとおり（試運転なら作るだけ、本番なら投稿まで）
//   node run.mjs --mode dry          作るだけ（投稿しない）
//   node run.mjs --mode post         投稿する（管理ページで投稿をオフにしていても）
//   node run.mjs --topic genre       ネタを決める
//   node run.mjs --force             今日もう作っていても作る
//   node run.mjs --local --all       手元で全部のネタの絵を out/ に作るだけ（サーバーには何も送らない。Edge を使う）
// 流れ: 設定と記録を読む → 前の投稿の数字を取る → AB テストを進める → ネタと型を決める → 絵 → 置き場所に上げる → 投稿 → 記録
import { mkdir, writeFile, readFile, appendFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { API, loadContext, ymd, mdh } from './data.mjs';
import { TOPICS, postersFor, saleTag } from './topics.mjs';
import { KINDS, cover, end } from './slides.mjs';
import { renderAll } from './render.mjs';
import * as ig from './ig.mjs';

const DAY = 86400e3;
const HERE = fileURLToPath(new URL('.', import.meta.url));

// ---- AB テスト（1回に変えるのは1つだけ。2週間ずつ。勝った型を残して次へ） ----
export const TESTS = [
  { key: 'cover', name: '1枚目：問い か 答え', A: { cover: 'q' }, B: { cover: 'a' } },
  { key: 'cat', name: 'バズ狙い か 役に立つ情報', A: { cat: 'buzz' }, B: { cat: 'info' } },
  { key: 'visual', name: '表紙：文字だけ か ポスター入り', A: { visual: 'text' }, B: { visual: 'poster' } },
  { key: 'tags', name: 'ハッシュタグ 3個 か 5個', A: { tags: 3 }, B: { tags: 5 } },
];
const BASE = { cover: 'q', visual: 'text', tags: 5 };
const TEST_DAYS = 14, TEST_MIN = 3, EXPLORE = 0.3;

// 点数 =（保存 + 送る×2 + コメント×2）÷ 見た人数
export function score(m) {
  if (!m || !m.reach) return null;
  return ((m.saved || 0) + (m.shares || 0) * 2 + (m.comments || 0) * 2) / m.reach;
}
export function armStats(posts, key, round) {
  const out = { A: { n: 0, sum: 0, reach: 0 }, B: { n: 0, sum: 0, reach: 0 } };
  for (const p of posts) {
    if (p.test !== key || (round != null && p.round !== round) || !p.arm) continue;
    const s = score(p.m);
    if (s == null) continue;
    out[p.arm].n++; out[p.arm].sum += s; out[p.arm].reach += p.m.reach;
  }
  for (const k of ['A', 'B']) out[k].avg = out[k].n ? out[k].sum / out[k].n : null;
  return out;
}

// 2週間たって、両方に3本以上の数字があれば勝ち負けを決めて次のテストへ（4週間たっても足りなければ、ある分で決める）
function advanceTest(log, now) {
  const t = log.test;
  if (t.i >= TESTS.length) {
    // 全部終わったら、最後に決めてから8週間で最初からやり直す（流行りが変わるため）
    const last = log.wins[log.wins.length - 1];
    if (last && now - last.at > 56 * DAY) { t.i = 0; t.from = 0; t.round = (t.round || 0) + 1; }
    return;
  }
  if (!t.from || now - t.from < TEST_DAYS * DAY) return;
  const T = TESTS[t.i], st = armStats(log.posts, T.key, t.round || 0);
  const enough = st.A.n >= TEST_MIN && st.B.n >= TEST_MIN;
  const late = now - t.from >= 2 * TEST_DAYS * DAY && st.A.n && st.B.n;
  if (!enough && !late) return;
  const win = st.B.avg > st.A.avg ? 'B' : 'A';
  log.wins.push({ test: T.key, name: T.name, win, A: st.A, B: st.B, at: now });
  for (const k of Object.keys(T[win])) if (k !== 'cat') log.base[k] = T[win][k];
  if (T.key === 'cat') log.base.mix = win === 'B' ? 'info' : 'buzz';
  t.i++; t.from = 0;
}

// 今回の型（テストの A/B と、勝った型）
function chooseVariant(log, now, r) {
  const t = log.test, v = { ...BASE, ...log.base };
  let T = t.i < TESTS.length ? TESTS[t.i] : null, arm = '';
  if (!T && r() < EXPLORE) T = TESTS[Math.floor(r() * TESTS.length)];
  if (T) {
    const done = log.posts.filter((p) => p.test === T.key && p.round === (t.round || 0) && !p.err).length;
    arm = done % 2 ? 'B' : 'A';
    Object.assign(v, T[arm]);
  }
  return { v, test: T ? T.key : 'base', arm, round: t.round || 0 };
}

// ネタを決める（カテゴリの中で、いちばん長く使っていないもの）
function chooseTopic(ctx, log, v, testKey, want) {
  const lastUse = (k) => { const p = [...log.posts].reverse().find((x) => x.topic === k && !x.err); return p ? p.at : 0; };
  const made = (k) => { try { return TOPICS[k].make(ctx); } catch (e) { console.warn(k, e.message); return null; } };
  if (want && !TOPICS[want]) throw new Error(`ネタ ${want} はありません（${Object.keys(TOPICS).join(' ')}）`);
  if (want) { const s = made(want); if (!s) throw new Error(`ネタ ${want} は今は作れません`); return { key: want, cat: TOPICS[want].cat, spec: s }; }
  let cat = v.cat;
  if (!cat) {
    // ふだんはバズ狙い 2：情報 1（テストで情報が勝ったら逆）
    const recent = log.posts.filter((p) => !p.err).slice(-2);
    const minor = log.base.mix === 'info' ? 'buzz' : 'info';
    cat = recent.length === 2 && recent.every((p) => p.cat !== minor) ? minor : (log.base.mix || 'buzz');
  }
  for (const c of [cat, cat === 'buzz' ? 'info' : 'buzz']) {
    const keys = Object.keys(TOPICS).filter((k) => TOPICS[k].cat === c).sort((a, b) => lastUse(a) - lastUse(b));
    for (const k of keys) {
      const s = made(k);
      if (!s) continue;
      if (testKey === 'cover' && !s.cover.a) continue; // 「問いか答えか」のテスト中は、答えの表紙があるネタだけ
      return { key: k, cat: c, spec: s };
    }
  }
  throw new Error('作れるネタがありません');
}

// 絵の HTML（表紙 + 中身 + 最後の1枚。インスタは10枚まで）
function buildHtml(ctx, spec, v) {
  const src = `Steam ストアの価格・${mdh(ctx.now)} 時点`;
  const body = spec.slides.slice(0, 8);
  const total = body.length + 2;
  const foot = (i) => ({ src, no: `${i + 1} / ${total}` });
  const cv = { ...spec.cover, posters: spec.cover.posters || postersFor(ctx) };
  return [cover(cv, v, foot(0))]
    .concat(body.map((sp, i) => KINDS[sp.kind](sp, foot(i + 1))))
    .concat([end({}, foot(total - 1))]);
}

async function readTags() {
  try {
    return (await readFile(HERE + 'tags.txt', 'utf8')).split(/\r?\n/).map((s) => s.trim()).filter((s) => /^#\S+$/.test(s));
  } catch (e) { return ['#steam', '#steamセール']; }
}
async function buildCaption(ctx, spec, v) {
  const plain = (s) => String(s).replace(/[【】]/g, '').replace(/\n/g, '');
  const head = plain(v.cover === 'a' && spec.cover.a ? spec.cover.a : spec.cover.q);
  const tags = [...new Set([saleTag(ctx.now)].filter(Boolean).concat(await readTags()))].slice(0, v.tags || 5);
  return [head, '', ...spec.caption.lines, '', `※${mdh(ctx.now)} 時点の日本の価格。セールの終わりはゲームごとに違います`, '', spec.caption.ask, '',
    'ウィッシュリストを「買う順」に並べて、全部買うといくらかも分かる無料ツール「Steam Wishlist Ranker」はプロフィールのリンクから（非公式・登録なし）', '',
    tags.join(' ')].join('\n');
}

// ---- サーバー（Worker）とのやりとり ----
function sns(path, opt = {}) {
  const key = process.env.SNS_KEY || '';
  if (!/^[0-9a-f]{48}$/.test(key)) throw new Error('SNS_KEY がありません（GitHub の Secrets に入れてください）');
  return fetch(API + path, { ...opt, headers: { Authorization: 'Sns ' + key, ...(opt.headers || {}) } }).then(async (res) => {
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`${path}: ${d.error || res.status}`);
    return d;
  });
}
const postJSON = (path, body) => sns(path, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } });

function parseArgs(a) {
  const o = {};
  for (let i = 0; i < a.length; i++) {
    if (!a[i].startsWith('--')) continue;
    const k = a[i].slice(2), nx = a[i + 1];
    if (nx != null && !nx.startsWith('--')) { o[k] = nx; i++; } else o[k] = true;
  }
  return o;
}

// 手元で絵だけ作る
async function local(o) {
  const ctx = await loadContext(o.now ? Date.parse(o.now) : Date.now());
  const dir = HERE + 'out/';
  await mkdir(dir, { recursive: true });
  const keys = o.topic ? [o.topic] : Object.keys(TOPICS);
  const jobs = [];
  for (const k of keys) {
    const spec = TOPICS[k].make(ctx);
    if (!spec) { console.log(`${k}: 今は作れません`); continue; }
    const covers = o.cover ? [o.cover] : spec.cover.a ? ['q', 'a'] : ['q'];
    for (const c of covers) {
      const v = { ...BASE, cover: c, visual: o.visual || 'text' };
      jobs.push({ name: `${k}-${c}${v.visual === 'poster' ? '-p' : ''}`, html: buildHtml(ctx, spec, v), cap: await buildCaption(ctx, spec, v), only: o.all || c === covers[0] ? null : 1 });
    }
  }
  for (const j of jobs) {
    const htmls = j.only ? j.html.slice(0, 1) : j.html; // 2通り目は表紙だけ
    const imgs = await renderAll(htmls, process.env.SNS_BROWSER || 'msedge');
    for (let i = 0; i < imgs.length; i++) await writeFile(`${dir}${j.name}-${i + 1}.jpg`, imgs[i]);
    await writeFile(`${dir}${j.name}.txt`, j.cap);
    console.log(`${j.name}: ${imgs.length}枚`);
  }
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  if (o.local) return local(o);
  const now = Date.now(), mode = o.mode || 'auto';
  const summary = [];
  const conf = await sns('/sns/conf');
  const log = await sns('/sns/log');
  log.posts = log.posts || []; log.wins = log.wins || []; log.base = log.base || {}; log.test = log.test || { i: 0, from: 0, round: 0 };

  // インスタの鍵：アカウントの ID を調べる・期限を延ばす（7日ごと）
  let token = conf.igToken || '', user = conf.igUser || '';
  if (token) {
    try {
      if (ig.isIgToken(token) && now - (conf.tokenAt || 0) > 7 * DAY) { token = await ig.refresh(token); await postJSON('/sns/conf', { igToken: token }); console.log('インスタの鍵を延ばしました'); }
      if (!user) { const m = await ig.me(token, process.env.IG_USER); user = m.user; await postJSON('/sns/conf', { igUser: m.user, igName: m.name }); console.log('インスタ: @' + m.name); }
      log.igErr = '';
    } catch (e) { console.warn(e.message); summary.push('- インスタの鍵: ' + e.message); log.igErr = e.message; }
  }

  // 前の投稿の数字（投稿から約2日後に1回）
  if (token) for (const p of log.posts) {
    if (!p.ig || !p.ig.id || p.m || now - p.at < 44 * 3600e3) continue;
    try { p.m = { ...(await ig.insights(token, p.ig.id)), at: now }; console.log(`数字: ${p.topic} ${JSON.stringify(p.m)}`); } catch (e) { console.warn(`数字を取れませんでした ${p.ig.id}: ${e.message}`); }
  }
  advanceTest(log, now);

  const today = ymd(now);
  const doPost = mode === 'post' || (mode === 'auto' && conf.post);
  if (!o.force && log.posts.some((p) => ymd(p.at) === today && !p.err && (p.ig || !doPost))) {
    console.log('今日はもう作っています（--force で作り直し）');
  } else {
    const ctx = await loadContext(now);
    const r = Math.random;
    const pick = chooseVariant(log, now, r);
    const topic = chooseTopic(ctx, log, pick.v, pick.test, o.topic);
    const htmls = buildHtml(ctx, topic.spec, pick.v);
    const caption = await buildCaption(ctx, topic.spec, pick.v);
    console.log(`ネタ: ${topic.key}（${topic.cat}）テスト: ${pick.test} ${pick.arm} 型: ${JSON.stringify(pick.v)}`);
    const imgs = await renderAll(htmls);
    const id = today + '-' + Math.random().toString(36).slice(2, 10);
    const files = [];
    for (let i = 0; i < imgs.length; i++) {
      const d = await sns(`/sns/f/${id}-${i + 1}.jpg`, { method: 'PUT', body: imgs[i], headers: { 'Content-Type': 'image/jpeg' } });
      files.push(d.url);
    }
    const entry = { id, at: now, topic: topic.key, cat: topic.cat, title: topic.spec.title, test: pick.test, arm: pick.arm, round: pick.round, v: pick.v, files, caption, dry: !doPost };
    if (doPost) {
      try {
        if (!token || !user) throw new Error('インスタの鍵がありません（/sns/admin で入れてください）');
        entry.ig = await ig.publishImages(token, user, files, caption);
        if (pick.test !== 'base' && !log.test.from && log.test.i < TESTS.length) log.test.from = now;
        console.log('投稿しました: ' + entry.ig.permalink);
      } catch (e) { entry.err = e.message; console.error(e.message); }
    }
    log.posts.push(entry);
    summary.push(`## ${entry.title}（${entry.dry ? '試運転・投稿なし' : entry.err ? '投稿の失敗' : '投稿'}）`, '',
      `テスト: ${pick.test} ${pick.arm}　型: ${JSON.stringify(pick.v)}`, '', ...(entry.ig ? [entry.ig.permalink, ''] : []), ...(entry.err ? ['失敗: ' + entry.err, ''] : []),
      '```', caption, '```', '', ...files.map((u, i) => `<img src="${u}" width="270" alt="${i + 1}">`));
  }
  log.posts = log.posts.slice(-200);
  await postJSON('/sns/log', log);
  if (process.env.GITHUB_STEP_SUMMARY && summary.length) await appendFile(process.env.GITHUB_STEP_SUMMARY, summary.join('\n') + '\n');
  const failed = log.posts.length && log.posts[log.posts.length - 1].err && ymd(log.posts[log.posts.length - 1].at) === today;
  if (failed) process.exitCode = 1;
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
