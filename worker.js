const SITE_ORIGIN = 'https://steam-wishlist-ranker.pages.dev';
// 旧URL（Vercel）。切り替えの途中でも動くように残している。お知らせページだけになったら消してよい
const OLD_ORIGIN = 'https://steam-wishlist-ranker.vercel.app';
const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

// ITAD の過去最安値は、同じゲームを何度も問い合わせないよう、6時間だけ覚えておく（国ごと）
const LOW_CACHE = new Map();
const LOW_TTL = 6 * 60 * 60 * 1000;

// 国 → 通貨（GetItems は通貨コードを返さないので、appdetails で 1 本だけ調べて 6 時間覚えておく）
const CUR_CACHE = new Map();

// アプリの表示言語 → Steam の言語名
const STEAM_LANGS = { ja: 'japanese', en: 'english', zh: 'schinese', ru: 'russian', pt: 'brazilian', de: 'german' };

// 価格を取る国。?cc= があればそれ、なければアクセス元の国（Cloudflare が IP から判定）、わからなければ日本
function countryOf(request, url) {
  const q = (url.searchParams.get('cc') || '').toUpperCase();
  if (/^[A-Z]{2}$/.test(q)) return q;
  const c = ((request.cf && request.cf.country) || '').toUpperCase();
  if (/^[A-Z]{2}$/.test(c) && c !== 'XX') return c;
  return 'JP';
}

function corsHeaders(request) {
  const origin = request.headers.get('Origin') || '';
  const allowed = origin === SITE_ORIGIN || origin === OLD_ORIGIN || LOCAL_ORIGIN.test(origin);
  return {
    'Access-Control-Allow-Origin': allowed ? origin : SITE_ORIGIN,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
  };
}

async function itadPost(env, path, body) {
  const res = await fetch('https://api.isthereanydeal.com' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'ITAD-API-Key': env.ITAD_KEY },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error('itad ' + res.status);
  return res.json();
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const cors = corsHeaders(request);

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: cors });
    }

    const json = (data, status = 200, extra = {}) =>
      new Response(JSON.stringify(data), {
        status,
        headers: { ...cors, 'Content-Type': 'application/json', ...extra },
      });

    // Steam に問い合わせて JSON を取り出す共通処理
    const callSteam = async (target, init) => {
      try {
        const res = await fetch(target, init);
        const text = await res.text();
        try {
          return { data: JSON.parse(text), res };
        } catch (e) {
          return { error: json({ error: 'Steam からの応答を読み取れませんでした', status: res.status }, 502) };
        }
      } catch (e) {
        return { error: json({ error: 'Steam に接続できませんでした' }, 502) };
      }
    };

    // ウィッシュリスト取得（キー不要。steamid だけで取得する）
    if (path === '/wishlist') {
      const steamid = url.searchParams.get('steamid');
      if (!steamid) return json({ error: 'steamid が必要です' }, 400);
      if (!/^\d{5,20}$/.test(steamid)) {
        return json({ error: 'steamid の形式が正しくありません' }, 400);
      }
      const r = await callSteam(
        `https://api.steampowered.com/IWishlistService/GetWishlist/v1/?steamid=${encodeURIComponent(steamid)}`,
        { cache: 'no-store' }
      );
      if (r.error) return r.error;
      return json(r.data);
    }

    // 名前入りの URL（/id/名前/）から SteamID64 を調べる（キー不要。プロフィールの XML を読む。1時間キャッシュ）
    if (path === '/resolve') {
      const name = url.searchParams.get('vanity') || '';
      if (!/^[A-Za-z0-9_-]{2,64}$/.test(name)) return json({ error: 'vanity の形式が正しくありません' }, 400);
      try {
        const res = await fetch(`https://steamcommunity.com/id/${name}/?xml=1`, {
          cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 3600, '300-599': 0 } },
        });
        const text = await res.text();
        const m = text.match(/<steamID64>(\d{5,20})<\/steamID64>/);
        if (!m) return json({ error: 'アカウントが見つかりません' }, 404);
        return json({ steamid: m[1] });
      } catch (e) {
        return json({ error: 'Steam に接続できませんでした' }, 502);
      }
    }

    // ゲーム詳細取得（6時間キャッシュ。国と言語が URL に入るので、キャッシュも国・言語ごとに分かれる）
    if (path === '/appdetails') {
      const appid = url.searchParams.get('appid');
      if (!appid) return json({ error: 'appid が必要です' }, 400);
      if (!/^\d{1,10}$/.test(appid)) return json({ error: 'appid の形式が正しくありません' }, 400);
      const cc = countryOf(request, url).toLowerCase();
      const lang = STEAM_LANGS[url.searchParams.get('l')] || 'japanese';
      const r = await callSteam(
        `https://store.steampowered.com/api/appdetails?appids=${appid}&cc=${cc}&l=${lang}&filters=basic,price_overview,release_date,header_image`,
        { cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 21600, '300-599': 0 } } }
      );
      if (r.error) return r.error;
      return json(r.data, 200, { 'X-Swr-Cache': r.res.headers.get('cf-cache-status') || 'NONE' });
    }

    // ゲーム情報のまとめ取得（最大 100 本。IStoreBrowseService/GetItems、キー不要）
    // 1 本ずつの /appdetails より大幅に速く、Worker の呼び出しも少ない。取れなかったものはアプリ側で /appdetails に回す
    if (path === '/items') {
      const ids = (url.searchParams.get('appids') || '')
        .split(',')
        .filter((x) => /^\d{1,10}$/.test(x))
        .slice(0, 100);
      if (!ids.length) return json({ error: 'appids が必要です' }, 400);
      const cc = countryOf(request, url);
      const lang = STEAM_LANGS[url.searchParams.get('l')] || 'japanese';
      const input = {
        ids: ids.map((a) => ({ appid: Number(a) })),
        context: { language: lang, country_code: cc },
        data_request: { include_assets: true, include_release: true },
      };
      const cache = { cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 21600, '300-599': 0 } } };
      const r = await callSteam(
        'https://api.steampowered.com/IStoreBrowseService/GetItems/v1?input_json=' + encodeURIComponent(JSON.stringify(input)),
        cache
      );
      if (r.error) return r.error;
      const list = (r.data && r.data.response && r.data.response.store_items) || [];
      const items = {};
      let pricedId = null;
      for (const it of list) {
        if (!it || it.success !== 1 || !it.appid || !it.name) continue;
        const a = it.assets || {};
        const img = a.asset_url_format && a.header
          ? 'https://shared.akamai.steamstatic.com/store_item_assets/' + a.asset_url_format.replace('${FILENAME}', a.header)
          : '';
        const rel = it.release || {};
        const bp = it.best_purchase_option || null;
        let p = null;
        if (bp && bp.final_price_in_cents != null) {
          const ad = bp.active_discounts && bp.active_discounts[0];
          p = {
            final: Number(bp.final_price_in_cents),
            orig: Number(bp.original_price_in_cents || bp.final_price_in_cents),
            pct: bp.discount_pct || 0,
            ff: bp.formatted_final_price || '',
            of: bp.formatted_original_price || '',
            end: (ad && ad.discount_end_date) || 0,
          };
          if (!pricedId) pricedId = it.appid;
        }
        items[it.appid] = {
          name: it.name,
          img,
          date: rel.steam_release_date || rel.original_release_date || 0,
          soon: !!rel.is_coming_soon,
          soonText: rel.custom_release_date_message || '',
          // 発売前の日付の見せ方（date_year=年だけ / date_quarter=四半期 / date_month=年月 / date_full=日付）
          disp: rel.coming_soon_display || '',
          free: !!it.is_free,
          p,
        };
      }
      let cur = CUR_CACHE.get(cc);
      if ((!cur || Date.now() - cur.t > LOW_TTL) && pricedId) {
        const c = await callSteam(
          `https://store.steampowered.com/api/appdetails?appids=${pricedId}&cc=${cc.toLowerCase()}&filters=price_overview`,
          cache
        );
        const po = c.data && c.data[pricedId] && c.data[pricedId].data && c.data[pricedId].data.price_overview;
        if (po && po.currency) {
          cur = { t: Date.now(), v: po.currency };
          CUR_CACHE.set(cc, cur);
        }
      }
      return json({ items, cur: (cur && cur.v) || '', cc });
    }

    // Steam での過去最安値（IsThereAnyDeal API）。ITAD_KEY を設定したときだけ動く
    if (path === '/pricelow') {
      if (!env.ITAD_KEY) return json({ error: 'ITAD_KEY が設定されていません' }, 501);
      const ids = (url.searchParams.get('appids') || '')
        .split(',')
        .filter((x) => /^\d{1,10}$/.test(x))
        .slice(0, 200);
      if (!ids.length) return json({ error: 'appids が必要です' }, 400);
      const country = countryOf(request, url);
      const now = Date.now();
      const lows = {};
      const need = [];
      for (const id of ids) {
        const c = LOW_CACHE.get(country + ':' + id);
        if (c && now - c.t < LOW_TTL) {
          if (c.v) lows[id] = c.v;
        } else {
          need.push(id);
        }
      }
      if (need.length) {
        try {
          // 1) Steam の appid を ITAD のゲームIDに変換
          const map = await itadPost(env, '/lookup/id/shop/61/v1', need.map((i) => 'app/' + i));
          const gidToApp = {};
          const gids = [];
          for (const i of need) {
            const g = map['app/' + i];
            if (g) {
              gidToApp[g] = i;
              gids.push(g);
            } else {
              LOW_CACHE.set(country + ':' + i, { t: now, v: null });
            }
          }
          // 2) Steam だけの過去最安値（その国の通貨）
          if (gids.length) {
            const rows = await itadPost(env, '/games/storelow/v2?country=' + country + '&shops=61', gids);
            const got = {};
            for (const row of rows) {
              const list = row.lows || [];
              const low = list.find((l) => l.shop && l.shop.id === 61) || list[0];
              const app = gidToApp[row.id];
              if (app && low && low.price) {
                got[app] = {
                  p: low.price.amount,
                  c: low.price.currency,
                  cut: low.cut || 0,
                  ts: String(low.timestamp || '').slice(0, 10),
                };
              }
            }
            for (const g of gids) {
              const app = gidToApp[g];
              LOW_CACHE.set(country + ':' + app, { t: now, v: got[app] || null });
              if (got[app]) lows[app] = got[app];
            }
          }
        } catch (e) {
          return json({ error: '価格履歴を取得できませんでした' }, 502);
        }
      }
      return json({ lows, source: 'IsThereAnyDeal', country });
    }

    // ---- インスタの自動投稿（GitHub Actions の sns/run.mjs が使う。KV の SNS が要る） ----
    if (path.startsWith('/sns/')) return sns(request, env, url, path, json);

    return json({ error: 'Not Found' }, 404);
  }
};

// ===== インスタの自動投稿 =====
// KV（binding 名 SNS）に、設定 conf・記録 log・絵 f:<名前>（14日で消える）を置く。
// Actions は「Authorization: Sns <鍵>」で名乗る。鍵は /sns/admin で作り、ここには sha256 だけ置く
//   GET  /sns/f/<名前>.jpg      絵（インスタが読みに来る）
//   PUT  /sns/f/<名前>.jpg      絵を置く（鍵）
//   GET/POST /sns/conf・/sns/log  設定と記録（鍵。Actions が変えられるのはインスタの鍵・番号・名前だけ）
//   GET  /sns/admin             管理ページ（投稿のオンオフ・インスタの鍵・鍵を作る・記録）
//   POST /sns/admin/api         ↑が使う（鍵。まだ鍵が無いときだけ、鍵なしで「最初の鍵を作る」ができる）
const SNS_FILE_RE = /^\/sns\/f\/([0-9a-z-]{8,64})\.jpg$/;

async function sha256hex(s) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
async function snsGet(env, k, def) {
  const v = await env.SNS.get(k);
  if (!v) return def;
  try { return JSON.parse(v); } catch (e) { return def; }
}
async function snsKeyOk(request, conf) {
  const m = (request.headers.get('Authorization') || '').match(/^Sns ([0-9a-f]{48})$/);
  return !!(m && conf.keyHash && conf.keyHash === (await sha256hex(m[1])));
}
function newKey() { return [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join(''); }
function snsMask(conf) {
  return {
    post: !!conf.post, key: !!conf.keyHash, keyAt: conf.keyAt || 0,
    ig: conf.igToken ? { user: conf.igUser || '', name: conf.igName || '', tail: conf.igToken.slice(-4), at: conf.tokenAt || 0 } : null,
  };
}

async function sns(request, env, url, path, json) {
  if (!env.SNS) return json({ error: 'KV の SNS がつながっていません（Worker の設定 → バインディング）' }, 500);
  const file = path.match(SNS_FILE_RE);
  if (file) {
    const k = 'f:' + file[1];
    if (request.method === 'PUT') {
      if (!(await snsKeyOk(request, await snsGet(env, 'conf', {})))) return json({ error: 'unauthorized' }, 401);
      const buf = await request.arrayBuffer();
      if (!buf.byteLength) return json({ error: '空です' }, 400);
      if (buf.byteLength > 8 * 1024 * 1024) return json({ error: '大きすぎます（8MB まで）' }, 413);
      await env.SNS.put(k, buf, { expirationTtl: 14 * 86400 });
      return json({ ok: true, url: url.origin + path });
    }
    const v = await env.SNS.get(k, 'arrayBuffer');
    if (!v) return new Response('not found', { status: 404 });
    return new Response(v, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=86400' } });
  }

  if (path === '/sns/conf' || path === '/sns/log') {
    const conf = await snsGet(env, 'conf', {});
    if (!(await snsKeyOk(request, conf))) return json({ error: 'unauthorized' }, 401);
    const isConf = path === '/sns/conf';
    if (request.method === 'POST') {
      let body;
      try { body = await request.json(); } catch (e) { return json({ error: 'JSON が読めない' }, 400); }
      if (!body || typeof body !== 'object') return json({ error: 'JSON が不正' }, 400);
      if (isConf) {
        if (typeof body.igToken === 'string' && body.igToken) { conf.igToken = body.igToken; conf.tokenAt = Date.now(); }
        if (typeof body.igUser === 'string') conf.igUser = body.igUser.slice(0, 40);
        if (typeof body.igName === 'string') conf.igName = body.igName.slice(0, 60);
        await env.SNS.put('conf', JSON.stringify(conf));
        return json({ ok: true });
      }
      const s = JSON.stringify(body);
      if (s.length > 900 * 1024) return json({ error: '大きすぎます' }, 413);
      await env.SNS.put('log', s);
      return json({ ok: true });
    }
    if (isConf) return json({ post: !!conf.post, igToken: conf.igToken || '', tokenAt: conf.tokenAt || 0, igUser: conf.igUser || '', igName: conf.igName || '' }, 200, { 'Cache-Control': 'no-store' });
    return json(await snsGet(env, 'log', { posts: [] }), 200, { 'Cache-Control': 'no-store' });
  }

  if (path === '/sns/admin') {
    return new Response(SNS_ADMIN_HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'X-Frame-Options': 'DENY' } });
  }

  if (path === '/sns/admin/api' && request.method === 'POST') {
    const conf = await snsGet(env, 'conf', {});
    let body;
    try { body = await request.json(); } catch (e) { return json({ error: 'JSON が読めない' }, 400); }
    let key = '';
    if (!conf.keyHash) {
      // 最初の1回だけ：鍵なしで鍵を作れる（作ったらここは閉じる）
      if (!body.setup) return json({ needSetup: true });
      key = newKey(); conf.keyHash = await sha256hex(key); conf.keyAt = Date.now();
      await env.SNS.put('conf', JSON.stringify(conf));
      return json({ conf: snsMask(conf), log: { posts: [] }, key });
    }
    if (!(await snsKeyOk(request, conf))) return json({ error: '鍵が違います' }, 401);
    let changed = false;
    if (typeof body.post === 'boolean') { conf.post = body.post; changed = true; }
    if (typeof body.igToken === 'string') {
      const t = body.igToken.trim();
      if (t && !/^[A-Za-z0-9_\-.|]{20,1000}$/.test(t)) return json({ error: 'インスタの鍵の形が違います（コピーのときに空白や改行が入っていないか確かめてください）' }, 400);
      conf.igToken = t; conf.tokenAt = t ? Date.now() : 0; conf.igUser = ''; conf.igName = ''; changed = true;
    }
    if (body.makeKey) { key = newKey(); conf.keyHash = await sha256hex(key); conf.keyAt = Date.now(); changed = true; }
    if (changed) await env.SNS.put('conf', JSON.stringify(conf));
    return json({ conf: snsMask(conf), log: await snsGet(env, 'log', { posts: [] }), key }, 200, { 'Cache-Control': 'no-store' });
  }

  return json({ error: 'Not Found' }, 404);
}

// 管理ページ（このページの中のスクリプトは ES5）
const SNS_ADMIN_HTML = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>SNS の自動投稿 | Steam Wishlist Ranker</title>
<style>
body{margin:0;background:#121a24;color:#e6edf3;font:15px/1.6 system-ui,sans-serif}
main{max-width:880px;margin:0 auto;padding:20px 16px 60px}
h1{font-size:20px;margin:0 0 16px}h2{font-size:16px;margin:28px 0 8px;border-bottom:1px solid #2a3a4d;padding-bottom:4px}
input[type=password],input[type=text]{width:100%;box-sizing:border-box;background:#0c121a;color:#e6edf3;border:1px solid #2a3a4d;border-radius:6px;padding:8px}
button{background:#e6edf3;color:#121a24;border:0;border-radius:6px;padding:8px 14px;font-weight:700;cursor:pointer}
button.sub{background:transparent;color:#e6edf3;border:1px solid #2a3a4d}
.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:8px 0}
.muted{color:#93a7b8}.err{color:#ff8a80}.warn{color:#ffc21a}
.key{font-family:monospace;background:#0c121a;padding:8px;border-radius:6px;word-break:break-all;user-select:all}
.post{border-top:1px solid #2a3a4d;padding:12px 0}.post .imgs{display:flex;gap:6px;overflow-x:auto}.post img{width:150px;border-radius:4px}
pre{white-space:pre-wrap;background:#0c121a;padding:8px;border-radius:6px;font-size:13px}
table{border-collapse:collapse}td,th{padding:2px 10px 2px 0;text-align:left}
</style></head><body><main>
<h1>インスタの自動投稿</h1>
<div id="login"><div class="row"><input id="k" type="password" placeholder="SNS の鍵（48桁）" autocomplete="off"><button id="go">開く</button></div><p id="lmsg" class="muted"></p></div>
<div id="app" hidden></div>
</main><script>
var KEY = localStorage.getItem('swr_sns_key') || '';
function el(id){return document.getElementById(id);}
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
function day(ms){var d=new Date(ms);return (d.getMonth()+1)+'/'+d.getDate()+' '+d.getHours()+':'+('0'+d.getMinutes()).slice(-2);}
function api(body,cb){
  var x=new XMLHttpRequest();x.open('POST','/sns/admin/api');x.setRequestHeader('Content-Type','application/json');
  if(KEY)x.setRequestHeader('Authorization','Sns '+KEY);
  x.onload=function(){var d={};try{d=JSON.parse(x.responseText);}catch(e){}cb(x.status,d);};
  x.onerror=function(){cb(0,{error:'つながりませんでした'});};x.send(JSON.stringify(body||{}));
}
function load(body){
  api(body,function(st,d){
    if(d.needSetup){el('login').hidden=true;el('app').hidden=false;el('app').innerHTML='<p>まだ鍵がありません。最初の鍵を作ります（作れるのは鍵が無いときの1回だけです）。</p><button id="setup">最初の鍵を作る</button>';el('setup').onclick=function(){load({setup:true});};return;}
    if(st!==200){el('login').hidden=false;el('app').hidden=true;el('lmsg').className='err';el('lmsg').textContent=d.error||('エラー '+st);return;}
    if(d.key){KEY=d.key;localStorage.setItem('swr_sns_key',KEY);}
    el('login').hidden=true;el('app').hidden=false;render(d);
  });
}
function render(d){
  var c=d.conf,log=d.log||{posts:[]},h='';
  if(d.key)h+='<h2>新しい SNS の鍵</h2><p class="warn">この鍵は今だけ表示します。GitHub のリポジトリの Settings → Secrets and variables → Actions に、Name を SNS_KEY にして保存してください（前の鍵はもう使えません）。この端末には覚えさせました。</p><div class="key">'+esc(d.key)+'</div>';
  h+='<h2>投稿</h2><div class="row"><span>'+(c.post?'<b>投稿する</b>（予定の時刻にインスタへ出す）':'<b>試運転</b>（絵と文を作って記録するだけ）')+'</span><button id="tg" class="sub">'+(c.post?'試運転に戻す':'投稿を始める')+'</button></div>';
  h+='<h2>インスタの鍵</h2><p class="muted">'+(c.ig?('入っています（末尾 '+esc(c.ig.tail)+'、'+day(c.ig.at)+'）'+(c.ig.name?' @'+esc(c.ig.name):'')):'まだありません')+'</p><div class="row"><input id="ig" type="password" placeholder="インスタの鍵（EAA… か IGAA…）" autocomplete="off"><button id="igs">保存</button></div>'+(log.igErr?'<p class="err">'+esc(log.igErr)+'</p>':'');
  var t=log.test||{},w=log.wins||[];
  h+='<h2>AB テスト</h2><p class="muted">今のテスト：'+(t.i==null?'まだ':(t.i+1)+' 番目'+(t.from?'（'+day(t.from)+' から）':'（最初の投稿を待っています）'))+'</p>';
  if(w.length)h+='<table>'+w.map(function(x){return '<tr><td>'+esc(x.name)+'</td><td>勝ち '+x.win+'</td><td class="muted">A '+(x.A.avg==null?'-':x.A.avg.toFixed(3))+'（'+x.A.n+'本） B '+(x.B.avg==null?'-':x.B.avg.toFixed(3))+'（'+x.B.n+'本）</td></tr>';}).join('')+'</table>';
  h+='<h2>記録</h2>';
  var ps=(log.posts||[]).slice().reverse();
  if(!ps.length)h+='<p class="muted">まだありません。GitHub の Actions → sns → Run workflow で試運転を1回動かすと、ここに絵と文が出ます。</p>';
  for(var i=0;i<ps.length&&i<30;i++){var p=ps[i];
    h+='<div class="post"><div><b>'+esc(p.title)+'</b> <span class="muted">'+day(p.at)+'・'+esc(p.topic)+'・'+esc(p.test)+' '+esc(p.arm)+'</span> '+(p.err?'<span class="err">失敗：'+esc(p.err)+'</span>':p.dry?'<span class="muted">試運転</span>':p.ig&&p.ig.permalink?'<a href="'+esc(p.ig.permalink)+'" target="_blank" rel="noopener" style="color:#66c0f4">投稿を見る</a>':'')+'</div>';
    if(p.m)h+='<div class="muted">見た人 '+(p.m.reach||0)+'・保存 '+(p.m.saved||0)+'・送る '+(p.m.shares||0)+'・コメント '+(p.m.comments||0)+'・いいね '+(p.m.likes||0)+'</div>';
    h+='<div class="imgs">'+(p.files||[]).map(function(u){return '<a href="'+esc(u)+'" target="_blank" rel="noopener"><img src="'+esc(u)+'" alt="" loading="lazy"></a>';}).join('')+'</div><details><summary class="muted">文</summary><pre>'+esc(p.caption)+'</pre></details></div>';}
  h+='<h2>SNS の鍵</h2><p class="muted">'+(c.keyAt?day(c.keyAt)+' に作った鍵を使っています。':'')+'作り直すと前の鍵は使えなくなり、GitHub の SNS_KEY も入れ直しが要ります。</p><button id="mk" class="sub">鍵を作り直す</button>';
  el('app').innerHTML=h;
  el('tg').onclick=function(){if(c.post||confirm('インスタへの投稿を始めますか'))load({post:!c.post});};
  el('igs').onclick=function(){var v=el('ig').value.trim();if(v)load({igToken:v});};
  el('mk').onclick=function(){if(confirm('鍵を作り直しますか。GitHub の SNS_KEY の入れ直しが要ります'))load({makeKey:true});};
}
el('go').onclick=function(){KEY=el('k').value.trim();load({});};
load({});
</script></body></html>`;
