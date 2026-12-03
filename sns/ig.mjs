// インスタの API。自分のプロアカウントに投稿するだけなので Meta の審査はいらない
// 鍵は2種類どちらでも動く：インスタのログインの鍵（IGAA…、graph.instagram.com、60日で延長）と、
// Meta の統合ログイン（Facebook ログイン）の鍵（EAA…、graph.facebook.com。システムユーザーの鍵は期限なし）
// 画像は JPEG だけ。外から見られる URL を渡すと、インスタがそこから読みに来る
const VER = process.env.IG_API_VER || 'v23.0';
export const isIgToken = (token) => /^IG/.test(token);
const host = (token) => (isIgToken(token) ? 'https://graph.instagram.com/' : 'https://graph.facebook.com/') + VER;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(method, path, params, token) {
  const q = new URLSearchParams({ ...params, access_token: token });
  const G = host(token);
  const res = method === 'GET' ? await fetch(G + path + '?' + q) : await fetch(G + path, { method: 'POST', body: q });
  const d = await res.json().catch(() => ({}));
  if (!res.ok || d.error) {
    const e = new Error(`インスタ ${path}: ${d.error ? d.error.message : 'HTTP ' + res.status}`);
    e.code = d.error && d.error.code;
    throw e;
  }
  return d;
}

// 鍵のアカウント（投稿に使う ID と名前）
export async function me(token, hint) {
  if (isIgToken(token)) {
    const d = await call('GET', '/me', { fields: 'user_id,username' }, token);
    return { user: String(d.user_id || d.id), name: d.username || '' };
  }
  // Facebook 側の鍵：鍵に許可されたインスタのアカウントを探す（ページなしでも debug_token の target_ids に出る）
  let id = hint || '';
  if (!id) try {
    const d = await call('GET', '/debug_token', { input_token: token }, token);
    for (const g of (d.data && d.data.granular_scopes) || []) if (/^instagram_/.test(g.scope) && g.target_ids && g.target_ids.length) { id = g.target_ids[0]; break; }
  } catch (e) {}
  if (!id) {
    try {
      const d = await call('GET', '/me/accounts', { fields: 'instagram_business_account' }, token);
      const a = (d.data || []).find((x) => x.instagram_business_account);
      if (a) id = a.instagram_business_account.id;
    } catch (e) {}
  }
  if (!id) throw new Error('鍵からインスタのアカウントが見つかりませんでした（設定の「ビジネスアセット」に anibako_anime を入れてください）');
  const u = await call('GET', '/' + id, { fields: 'id,username' }, token);
  return { user: String(u.id), name: u.username || '' };
}

async function waitReady(id, token) {
  for (let i = 0; i < 40; i++) {
    const s = await call('GET', '/' + id, { fields: 'status_code' }, token);
    if (s.status_code === 'FINISHED') return;
    if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new Error('インスタが画像を受け取れませんでした（' + s.status_code + '）');
    await sleep(3000);
  }
  throw new Error('インスタの準備が終わりませんでした');
}

// 画像の入れ物を作る。置いたばかりの絵は KV の都合で、ほかの地域からは最大1分ほど見えない。
// そのときインスタは「Only photo or video can be accepted as media type」（9004）を返すので、待ってやり直す
async function createImage(token, user, params) {
  for (let i = 0; ; i++) {
    try {
      return (await call('POST', `/${user}/media`, params, token)).id;
    } catch (e) {
      const notYet = e.code === 9004 || /media type|download|fetch/i.test(e.message);
      if (!notYet || i >= 5) throw e;
      console.warn(`インスタが絵を読めませんでした。${20 * (i + 1)}秒待ってやり直します（${i + 1}/5）`);
      await sleep(20000 * (i + 1));
    }
  }
}

// 画像（1〜10枚）を投稿する → { id, permalink }
export async function publishImages(token, user, urls, caption) {
  let cid;
  if (urls.length === 1) {
    cid = await createImage(token, user, { image_url: urls[0], caption });
  } else {
    const kids = [];
    for (const u of urls.slice(0, 10)) kids.push(await createImage(token, user, { image_url: u, is_carousel_item: 'true' }));
    for (const k of kids) await waitReady(k, token);
    cid = (await call('POST', `/${user}/media`, { media_type: 'CAROUSEL', children: kids.join(','), caption }, token)).id;
  }
  await waitReady(cid, token);
  const p = await call('POST', `/${user}/media_publish`, { creation_id: cid }, token);
  let permalink = '';
  try { permalink = (await call('GET', '/' + p.id, { fields: 'permalink' }, token)).permalink || ''; } catch (e) {}
  return { id: p.id, permalink };
}

// 投稿の数字（見た人数・保存・送る・コメント・いいね）
export async function insights(token, id) {
  const sets = ['reach,saved,shares,comments,likes,views', 'reach,saved,shares,comments,likes', 'reach,saved,comments,likes'];
  let last;
  for (const metric of sets) {
    try {
      const d = await call('GET', `/${id}/insights`, { metric }, token);
      const out = {};
      for (const x of d.data || []) out[x.name] = x.total_value ? x.total_value.value : x.values && x.values[0] ? x.values[0].value : 0;
      return out;
    } catch (e) { last = e; }
  }
  throw last;
}

// 鍵の期限（60日）を延ばす → 新しい鍵（インスタのログインの鍵だけ）
export async function refresh(token) {
  const res = await fetch('https://graph.instagram.com/refresh_access_token?' + new URLSearchParams({ grant_type: 'ig_refresh_token', access_token: token }));
  const d = await res.json().catch(() => ({}));
  if (!res.ok || !d.access_token) throw new Error('インスタの鍵を延ばせませんでした: ' + (d.error ? d.error.message : res.status));
  return d.access_token;
}
