'use strict';

/**
 * Playwright 練習用サンプルサーバー
 * - Node 標準の http / fs / path / url のみを使用（Express 等なし）
 * - 全リクエストで認証用リクエストヘッダーを必須にする（無ければ 403）
 * - public/ の静的配信、jQuery は node_modules から配信
 * - ダミーデータ（data/items.json）を返す簡易 API
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';
// ヘッダー名は大文字小文字を区別しない（Node は小文字で受け取る）
const AUTH_HEADER_NAME = (process.env.AUTH_HEADER_NAME || 'X-Auth-User').trim();
// 空なら「値は何でもよい（空でなければ OK）」、指定があれば完全一致を要求
const AUTH_HEADER_VALUE = process.env.AUTH_HEADER_VALUE || '';

const PUBLIC_DIR = path.join(__dirname, 'public');
const JQUERY_FILE = path.join(path.dirname(require.resolve('jquery/package.json')), 'dist', 'jquery.min.js');

// メモリ上のデータ（「更新」はここに反映され、再起動で元に戻る）
const items = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'items.json'), 'utf8'));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function getAuthValue(req) {
  const v = req.headers[AUTH_HEADER_NAME.toLowerCase()];
  return Array.isArray(v) ? v[0] : v;
}

function isAuthorized(req) {
  const v = getAuthValue(req);
  if (v === undefined || v === '') return false;
  if (AUTH_HEADER_VALUE === '') return true;
  return v === AUTH_HEADER_VALUE;
}

function sendForbidden(req, res) {
  const received = getAuthValue(req);
  const reason = received === undefined || received === ''
    ? `リクエストヘッダー <code>${escapeHtml(AUTH_HEADER_NAME)}</code> がありません。`
    : `リクエストヘッダー <code>${escapeHtml(AUTH_HEADER_NAME)}</code> の値が一致しません。`;

  if (req.url.startsWith('/api/')) {
    res.writeHead(403, { 'Content-Type': MIME['.json'] });
    res.end(JSON.stringify({ error: 'ヘッダーが未設定です', header: AUTH_HEADER_NAME }));
    return;
  }
  res.writeHead(403, { 'Content-Type': MIME['.html'] });
  res.end(`<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<title>403 ヘッダーが未設定です</title>
<style>
  body { font-family: sans-serif; background: #fdf2f2; color: #333; padding: 40px; }
  .box { max-width: 640px; margin: 0 auto; background: #fff; border: 1px solid #e0b4b4; border-radius: 6px; padding: 24px 32px; }
  h1 { color: #b00020; font-size: 22px; }
  code { background: #f4f4f4; padding: 2px 6px; border-radius: 3px; }
</style>
</head>
<body>
  <div class="box" id="forbidden" role="alert">
    <h1 id="forbidden-title">403 ヘッダーが未設定です</h1>
    <p id="forbidden-reason">${reason}</p>
    <p>ModHeader などでリクエストヘッダー <code>${escapeHtml(AUTH_HEADER_NAME)}</code> を設定してから再読み込みしてください。</p>
  </div>
</body>
</html>`);
}

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

function sendFile(res, filePath) {
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      // ヘッダーの有無で結果が変わるのでキャッシュさせない
      'Cache-Control': 'no-store',
    });
    fs.createReadStream(filePath).pipe(res);
  });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 1e6) req.destroy();
    });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

function filterItems(q) {
  const keyword = (q.get('keyword') || '').trim();
  const category = q.get('category') || '';
  const status = q.get('status') || '';
  return items.filter((it) =>
    (!keyword || it.code.includes(keyword) || it.customer.includes(keyword)) &&
    (!category || it.category === category) &&
    (!status || it.status === status));
}

async function handleApi(req, res, url) {
  // GET /api/me : 受け取った認証ヘッダーの値を返す（ヘッダー表示用）
  if (url.pathname === '/api/me' && req.method === 'GET') {
    return sendJson(res, 200, { header: AUTH_HEADER_NAME, user: getAuthValue(req) });
  }
  // GET /api/items?keyword=&category=&status=
  if (url.pathname === '/api/items' && req.method === 'GET') {
    return sendJson(res, 200, filterItems(url.searchParams));
  }
  // GET / POST /api/items/:id
  const m = url.pathname.match(/^\/api\/items\/(\d+)$/);
  if (m) {
    const item = items.find((it) => it.id === Number(m[1]));
    if (!item) return sendJson(res, 404, { error: '該当データがありません' });
    if (req.method === 'GET') return sendJson(res, 200, item);
    if (req.method === 'POST') {
      let body;
      try {
        body = JSON.parse(await readBody(req) || '{}');
      } catch (e) {
        return sendJson(res, 400, { error: 'JSON が不正です' });
      }
      const allowedStatus = ['received', 'in_progress', 'done', 'cancelled'];
      if (body.status !== undefined) {
        if (!allowedStatus.includes(body.status)) return sendJson(res, 400, { error: 'ステータスが不正です' });
        item.status = body.status;
      }
      if (body.memo !== undefined) item.memo = String(body.memo).slice(0, 200);
      return sendJson(res, 200, item);
    }
    return sendJson(res, 405, { error: 'Method Not Allowed' });
  }
  return sendJson(res, 404, { error: 'Not Found' });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const auth = isAuthorized(req);
  console.log(`${new Date().toISOString()} ${req.method} ${url.pathname} -> ${auth ? 'OK' : '403'}`);

  // 全リクエストでヘッダーチェック
  if (!auth) return sendForbidden(req, res);

  try {
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);

    if (url.pathname === '/vendor/jquery.min.js') return sendFile(res, JQUERY_FILE);

    let pathname = decodeURIComponent(url.pathname);
    if (pathname.endsWith('/')) pathname += 'index.html';
    const filePath = path.normalize(path.join(PUBLIC_DIR, pathname));
    // ディレクトリトラバーサル対策
    if (!filePath.startsWith(PUBLIC_DIR + path.sep)) {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('400 Bad Request');
    }
    return sendFile(res, filePath);
  } catch (e) {
    console.error(e);
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('500 Internal Server Error');
  }
});

server.listen(PORT, HOST, () => {
  console.log(`サーバー起動: http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}/`);
  console.log(`必須ヘッダー: ${AUTH_HEADER_NAME}` + (AUTH_HEADER_VALUE ? ` = "${AUTH_HEADER_VALUE}"` : '（値は空でなければ何でも可）'));
});
