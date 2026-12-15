'use strict';
const http = require('node:http'), https = require('node:https'), crypto = require('node:crypto'), fs = require('node:fs'), path = require('node:path');
const PORT = process.env.PORT || 3000;
const TOKEN = process.env.BOT_TOKEN || '', BOT = process.env.BOT_USERNAME || '';
const SITE = (process.env.SITE_URL || '').replace(/\/+$/, '');
const CHAT = process.env.CHAT_ID || '@idy520', TG = process.env.TG_URL || 'https://t.me/idy520';
const CONTENT_FILE = process.env.CONTENT_FILE || '双组四特码_集成共识.html';
const TTL = 86400000, CACHE = 600000, mc = new Map();
const hmac = (k, s) => crypto.createHmac('sha256', k).update(s).digest('hex');
const eq = (a, b) => { try { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); } catch { return false; } };
const cookie = req => { const o = {}; (req.headers.cookie || '').split(';').forEach(p => { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); }); return o; };
function session(req) {
  const r = cookie(req)['tg_gate']; if (!r) return null;
  const d = r.lastIndexOf('.'); if (d < 0) return null;
  const p = r.slice(0, d); if (!eq(r.slice(d + 1), hmac(TOKEN, p))) return null;
  try { const o = JSON.parse(Buffer.from(p, 'base64url').toString()); return o.id && o.exp > Date.now() ? o : null; } catch { return null; }
}
function setCookie(id) {
  const p = Buffer.from(JSON.stringify({ id, exp: Date.now() + TTL })).toString('base64url');
  return 'tg_gate=' + encodeURIComponent(p + '.' + hmac(TOKEN, p)) + '; Path=/; Max-Age=86400; HttpOnly; SameSite=Lax; Secure';
}
const clrCookie = 'tg_gate=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax; Secure';
function verify(q) {
  if (!TOKEN) return false;
  const dc = Object.keys(q).filter(k => k !== 'hash').sort().map(k => k + '=' + q[k]).join('\n');
  if (!eq(hmac(crypto.createHash('sha256').update(TOKEN).digest(), dc), q.hash || '')) return false;
  const age = Math.floor(Date.now() / 1000) - Number(q.auth_date || 0);
  return age >= 0 && age < 86400;
}
function api(method, params) {
  return new Promise(ok => {
    const r = https.get('https://api.telegram.org/bot' + TOKEN + '/' + method + '?' + new URLSearchParams(params), { timeout: 8000 }, res => {
      let b = ''; res.on('data', c => b += c); res.on('end', () => { try { ok(JSON.parse(b)); } catch { ok(null); } });
    });
    r.on('error', () => ok(null)); r.on('timeout', () => { r.destroy(); ok(null); });
  });
}
async function member(id) {
  const h = mc.get(id); if (h && Date.now() - h.t < CACHE) return h.ok;
  const r = await api('getChatMember', { chat_id: CHAT, user_id: id });
  const s = r && r.ok && r.result && r.result.status;
  const v = ['creator', 'administrator', 'member'].includes(s) || (s === 'restricted' && r.result.is_member === true);
  mc.set(id, { t: Date.now(), ok: !!v }); return !!v;
}
const send = (res, c, b, h = {}) => { res.writeHead(c, Object.assign({ 'Cache-Control': 'no-store' }, h)); res.end(b); };
const json = (res, c, o) => send(res, c, JSON.stringify(o), { 'Content-Type': 'application/json; charset=utf-8' });
const go = (res, l, h) => send(res, 302, '', Object.assign({ Location: l }, h));

/* 解锁后的正文：仓库里的 HTML 文件，原样返回，脚本样式全部保留 */
let CONTENT = null;
function content() {
  if (CONTENT !== null) return CONTENT;
  for (const n of [CONTENT_FILE, 'content.html', '双组四特码_集成共识.html']) {
    try { CONTENT = fs.readFileSync(path.join(__dirname, n)); return CONTENT; } catch {}
  }
  CONTENT = Buffer.from('<!doctype html><html lang="zh-CN"><meta charset="utf-8"><body style="background:#0a0f1c;color:#eaf1ff;font:16px/1.6 system-ui;padding:40px">正文文件未找到，请把 HTML 以 content.html 上传到仓库。</body></html>');
  return CONTENT;
}

/* 未解锁时的锁屏页；验证通过后刷新本页即变成正文 */
const LOCK = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>加群后查看</title>
<style>*{box-sizing:border-box}body{margin:0;font-family:system-ui,sans-serif;background:#0f1220;color:#fff;line-height:1.7}
#lock{position:fixed;inset:0;background:rgba(8,10,20,.94);display:flex;align-items:center;justify-content:center;padding:20px;z-index:9}
.card{background:#171b2e;border:1px solid #2b3555;border-radius:20px;padding:28px 24px;max-width:420px;width:100%;text-align:center}
h1{font-size:21px;margin:0 0 8px}p{color:#9aa5c4;font-size:14px}
.btn{display:block;width:100%;margin:12px 0;padding:15px;border:0;border-radius:12px;background:linear-gradient(135deg,#3b82f6,#8b5cf6);color:#fff;font-size:16px;font-weight:700;text-decoration:none}
.btn2{background:#232a45;color:#dbe3ff}#tglogin{margin:16px 0;min-height:32px}#hint{font-size:13px;color:#ffb4b4;min-height:20px}</style></head><body>
<div id="lock"><div class="card"><h1>🔒 加群后查看</h1><p>先加入群 / 频道，再用 Telegram 登录完成验证。</p>
<a class="btn" id="jump" href="https://t.me/idy520">🚀 立即跳转加入群 / 频道</a><div id="tglogin"></div>
<button class="btn btn2" id="check">✅ 我已加入，查看内容</button><div id="hint"></div></div></div>
<script>/*__CONFIG__*/
var G=window.GATE||{TG_URL:'https://t.me/idy520'};
document.getElementById('jump').href=G.TG_URL;
(function(){var s=document.createElement('script');s.src='https://telegram.org/js/telegram-widget.js?22';
s.setAttribute('data-telegram-login',G.BOT_USERNAME||'');s.setAttribute('data-size','large');
s.setAttribute('data-auth-url',(G.SITE_URL||'')+'/auth/telegram');s.setAttribute('data-request-access','write');
document.getElementById('tglogin').appendChild(s);})();
function unlock(){location.replace('/');}
function status(){fetch('/api/gate-status',{credentials:'same-origin'}).then(function(r){return r.json()}).then(function(d){
if(d.unlocked)unlock();else if(d.reason==='left')document.getElementById('hint').textContent='检测到已不在群内，请重新加入';}).catch(function(){});}
document.getElementById('check').onclick=status;status();
</script></body></html>`;
const html = () => LOCK.replace('/*__CONFIG__*/', () => 'window.GATE=' + JSON.stringify({ BOT_USERNAME: BOT, SITE_URL: SITE, TG_URL: TG }) + ';');

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://localhost'), p = u.pathname;
  if (p === '/api/gate-status') {
    const s = session(req); if (!s) return json(res, 200, { unlocked: false, reason: 'no_session' });
    const ok = await member(String(s.id)); return json(res, 200, { unlocked: ok, reason: ok ? 'ok' : 'left' });
  }
  if (p === '/api/relock') return go(res, '/', { 'Set-Cookie': clrCookie });
  if (p === '/auth/telegram') {
    const q = Object.fromEntries(u.searchParams);
    if (!verify(q) || !q.id) return send(res, 403, 'forbidden');
    if (!(await member(String(q.id)))) return send(res, 403, 'not a member');
    return go(res, SITE || '/', { 'Set-Cookie': setCookie(String(q.id)) });
  }
  if (p === '/' || p === '/index.html' || p === '/content') {
    const s = session(req);
    const h = { 'Content-Type': 'text/html; charset=utf-8' };
    if (s && (await member(String(s.id)))) return send(res, 200, content(), h);
    return send(res, 200, html(), h);
  }
  return send(res, 404, 'not found');
}).listen(PORT, () => console.log('gate listening on ' + PORT));
