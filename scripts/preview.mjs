import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createFixtures, AVATAR } from './preview/fixtures.mjs';

/**
 * 本地预览：用一个假的抖音博主主页加载 dist/content.js，
 * 并用内存里的 chrome.* stub 替代真实扩展 API。
 *
 *   npm run build && npm run preview
 *   → http://127.0.0.1:45999/user/testuser?linked=1
 *
 * 仅用于开发调试，不会被打进扩展。
 */

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(root, 'dist');
const port = Number(process.env.PORT || 45999);

const fixtures = createFixtures();

const chromeStub = `
  window.__MOCK_FIXTURES__ = ${JSON.stringify(fixtures)};

  (function () {
    const linked = new URLSearchParams(location.search).has('linked');
    const presetUid = new URLSearchParams(location.search).get('uid') || '546195';
    const secUid = (location.pathname.match(/^\\/user\\/([^/?#]+)/) || [])[1] || '';
    const store = {};
    if (linked && secUid) store.dyBiliMap = { [secUid]: { uid: presetUid, updatedAt: Date.now() } };

    const clone = (value) => JSON.parse(JSON.stringify(value));
    const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

    const chromeApi = window.chrome || {};
    chromeApi.runtime = {
      getURL: (path) => path,
      sendMessage: async (message) => {
        await delay(220);
        const uid = String(message.uid || '');
        if (uid === '0') {
          return { ok: false, error: { kind: 'NOT_FOUND', message: '没有找到这个 B 站账号' } };
        }
        if (uid === '1') {
          return { ok: false, error: { kind: 'RISK', message: 'B站风控拦截（-352）' } };
        }
        if (uid === '2') {
          return { ok: true, data: { author: null, items: [], offset: '', hasMore: false } };
        }
        if (uid === '3') {
          return { ok: false, error: { kind: 'NETWORK', message: '网络请求失败' } };
        }
        if (message.offset === 'p2') return { ok: true, data: clone(window.__MOCK_FIXTURES__.page2) };
        return { ok: true, data: clone(window.__MOCK_FIXTURES__.page1) };
      }
    };
    chromeApi.storage = {
      local: {
        get: async (key) => ({ [key]: clone(store[key]) }),
        set: async (patch) => { Object.assign(store, clone(patch)); }
      },
      session: {
        get: async () => ({}),
        set: async () => {}
      }
    };
    window.chrome = chromeApi;
    window.__MOCK_STORE__ = store;
  })();
`;

const harnessHtml = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>测试博主 - 抖音</title>
<style>
  html, body { margin: 0; min-height: 100%; }
  body {
    background: #0d0e13;
    color: #e8e9ee;
    font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
  }
  .topbar {
    display: flex; align-items: center; gap: 14px;
    padding: 14px 24px; border-bottom: 1px solid rgba(255,255,255,.07);
    background: #12131a; position: sticky; top: 0; z-index: 5;
  }
  .logo { font-weight: 700; letter-spacing: .5px; }
  .topbar .hint { font-size: 12px; color: #6b7080; }
  .topbar .spacer { flex: 1; }
  .topbar button {
    border: 1px solid rgba(255,255,255,.14); background: transparent; color: #b8bcc9;
    font-size: 12px; padding: 6px 10px; border-radius: 8px; cursor: pointer;
  }
  .topbar button:hover { color: #fff; border-color: rgba(255,255,255,.3); }
  main { max-width: 1080px; margin: 0 auto; padding: 32px 24px; }
  .profile { display: flex; align-items: center; gap: 22px; }
  .profile .avatar {
    width: 96px; height: 96px; border-radius: 50%; background: #2a2c3a center/cover no-repeat;
    border: 1px solid rgba(255,255,255,.12);
  }
  .profile h1 { margin: 0 0 8px; font-size: 26px; }
  .profile .meta { margin: 0; color: #8b8f9c; font-size: 13px; }
  .profile .stats { display: flex; gap: 22px; margin-top: 12px; color: #8b8f9c; font-size: 13px; }
  .profile .stats b { color: #e8e9ee; font-size: 15px; margin-right: 4px; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; margin-top: 34px; }
  .tile {
    aspect-ratio: 3 / 4; border-radius: 12px;
    background: linear-gradient(160deg, #191b24, #11121a);
    border: 1px solid rgba(255,255,255,.05);
  }
  .note { margin-top: 26px; font-size: 12px; color: #5b6070; line-height: 1.8; }
</style>
</head>
<body>
  <div class="topbar">
    <span class="logo">抖音</span>
    <span class="hint">本地预览环境 · 扩展 UI 由 dist/content.js 提供</span>
    <span class="spacer"></span>
    <button type="button" id="switchProfile">切换到另一个博主</button>
    <button type="button" id="leaveProfile">离开博主主页</button>
    <button type="button" id="resetLink">清空关联</button>
  </div>

  <main>
    <section class="profile">
      <div class="avatar" style="background-image:url('${AVATAR}')"></div>
      <div>
        <h1>测试博主</h1>
        <p class="meta">抖音号：testuser</p>
        <div class="stats">
          <span><b>128</b>作品</span>
          <span><b>1.2万</b>粉丝</span>
          <span><b>9.8万</b>获赞</span>
        </div>
      </div>
    </section>

    <section class="grid">
      ${'<div class="tile"></div>'.repeat(8)}
    </section>

    <p class="note">
      这是一张本地假页面，用来验证扩展的浮动入口、抽屉、加载更多与关联流程。<br>
      地址加 ?linked=1 可模拟「已经关联过 B 站账号」的状态。
    </p>
  </main>

  <script>${chromeStub}</script>
  <script>
    function go(path, title) {
      history.pushState({}, '', path);
      document.title = title;
    }
    document.getElementById('switchProfile').addEventListener('click', () => {
      go('/user/another_user', '另一个博主 - 抖音');
    });
    document.getElementById('leaveProfile').addEventListener('click', () => {
      go('/', '抖音 - 记录美好生活');
    });
    document.getElementById('resetLink').addEventListener('click', () => {
      window.__MOCK_STORE__.dyBiliMap = {};
      location.href = '/user/testuser';
    });
  </script>
  <script src="/asset/content.js"></script>
</body>
</html>`;

const server = createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host || '127.0.0.1'}`);

  try {
    if (url.pathname === '/asset/content.js') {
      const code = await readFile(path.join(distDir, 'content.js'), 'utf8');
      response.writeHead(200, {
        'Content-Type': 'text/javascript; charset=utf-8',
        'Cache-Control': 'no-store'
      });
      response.end(code);
      return;
    }

    if (url.pathname === '/favicon.ico') {
      response.writeHead(204);
      response.end();
      return;
    }

    response.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store'
    });
    response.end(harnessHtml);
  } catch (error) {
    response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end(`预览失败：${error.message}\n\n请先运行 npm run build 生成 dist/content.js`);
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`预览地址（已关联）： http://127.0.0.1:${port}/user/testuser?linked=1`);
  console.log(`预览地址（未关联）： http://127.0.0.1:${port}/user/testuser`);
});
