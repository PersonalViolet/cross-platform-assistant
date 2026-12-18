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

const popupSeed = {
  dyBiliMap: {
    MS4wLjABAAAA_demo_creator: {
      nickname: '测试博主',
      updatedAt: Date.now(),
      platforms: {
        bilibili: { id: '546195', updatedAt: Date.now() },
        xiaohongshu: { id: '5f8a9c0d1e2b3a4c5d6e7f80', updatedAt: Date.now() },
        weibo: { id: '1234567890', updatedAt: Date.now() }
      }
    },
    MS4wLjABAAAA_legacy_creator: {
      uid: '777777',
      updatedAt: Date.now() - 86_400_000
    }
  }
};

const chromeStub = `
  window.__MOCK_FIXTURES__ = ${JSON.stringify(fixtures)};

  (function () {
    const params = new URLSearchParams(location.search);
    const linked = params.has('linked');
    const multi = params.has('multi');
    const presetUid = params.get('uid') || '546195';
    const secUid = (location.pathname.match(/^\\/user\\/([^/?#]+)/) || [])[1] || '';
    const store = {};
    if (linked && secUid) {
      store.dyBiliMap = multi
        ? {
            [secUid]: {
              nickname: '测试博主',
              updatedAt: Date.now(),
              platforms: {
                bilibili: { id: presetUid, updatedAt: Date.now() },
                xiaohongshu: { id: '5f8a9c0d1e2b3a4c5d6e7f80', updatedAt: Date.now() },
                weibo: { id: '1234567890', updatedAt: Date.now() }
              }
            }
          }
        : { [secUid]: { uid: presetUid, updatedAt: Date.now() } };
    }

    const clone = (value) => JSON.parse(JSON.stringify(value));
    const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

    const chromeApi = window.chrome || {};
    chromeApi.runtime = {
      getURL: (path) => path,
      sendMessage: async (message) => {
        await delay(220);
        if (message.type === 'bili:danmaku') {
          return { ok: true, data: clone(window.__MOCK_FIXTURES__.danmaku) };
        }
        if (message.type === 'bili:user-card') {
          return { ok: true, data: clone(window.__MOCK_FIXTURES__.biliUser) };
        }
        if (message.type === 'bili:resolve-sender') {
          if (message.midHash === '6939dc3c') {
            const user = clone(window.__MOCK_FIXTURES__.biliUser);
            return {
              ok: true,
              data: {
                mid: user.mid,
                name: user.name,
                face: user.face,
                sign: user.sign,
                level: user.level,
                fans: user.fans,
                candidates: [{ mid: user.mid, name: user.name, face: user.face, sign: user.sign }],
                ts: Date.now()
              }
            };
          }
          return {
            ok: true,
            data: { mid: '', name: '', face: '', sign: '', level: 0, fans: 0, candidates: [], ts: Date.now() }
          };
        }
        if (message.type === 'cpa:open-tab') {
          return { ok: true, data: { url: message.url } };
        }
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
    <button type="button" id="openPopup">打开管理页</button>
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
      地址加 ?linked=1 可模拟「已经关联过 B 站账号」；再加 &multi=1 可预览多平台名片。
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
    document.getElementById('openPopup').addEventListener('click', () => {
      location.href = '/popup';
    });
  </script>
  <script src="/asset/content.js"></script>
</body>
</html>`;

const danmakuHarnessHtml = (isDouyin) => `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>测试视频 - ${isDouyin ? '抖音' : '哔哩哔哩'}</title>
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
  .topbar a { color: #9fb4ff; font-size: 12px; }
  main { max-width: 980px; margin: 0 auto; padding: 32px 24px; }
  .player {
    aspect-ratio: 16 / 9; border-radius: 12px;
    background: radial-gradient(circle at 30% 30%, #243, #0d0e13 70%);
    border: 1px solid rgba(255,255,255,.07);
    display: grid; place-items: center; color: #596074; font-size: 15px;
  }
  .note { margin-top: 22px; font-size: 12px; color: #5b6070; line-height: 1.8; }
</style>
</head>
<body>
  <div class="topbar">
    <span class="logo">${isDouyin ? '抖音' : '哔哩哔哩'}</span>
    <span class="hint">本地预览环境 · 弹幕发送者面板</span>
    <span class="spacer"></span>
    <a href="/video/123456789">抖音视频预览</a>
    <a href="/video/BV1xx411c7mD">B站视频预览</a>
  </div>
  <main>
    <div class="player">${isDouyin ? '抖音视频预览' : 'B站视频预览'}（假页面）</div>
    <p class="note">
      右下角会出现「弹幕发送者」入口。${isDouyin
        ? '页面脚本会模拟调用 /aweme/v1/web/danmaku/get_v2/，主世界 hook 捕获响应后交给面板。'
        : '面板通过后台消息读取 mock 的 B 站弹幕数据。'}
    </p>
  </main>
  <script>${chromeStub}</script>
  <script src="/asset/danmaku-hook.js"></script>
  ${isDouyin ? `<script>
    setTimeout(() => {
      fetch('/aweme/v1/web/danmaku/get_v2/?aweme_id=123456789&item_id=123456789&offset=0')
        .catch(() => {});
    }, 350);
  </script>` : ''}
  <script src="/asset/danmaku.js"></script>
</body>
</html>`;

const popupHtml = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="color-scheme" content="light dark">
<title>跨平台助手 · 管理页预览</title>
</head>
<body>
<div id="app"></div>
<script>
  (function () {
    const store = ${JSON.stringify(popupSeed)};
    const clone = (value) => JSON.parse(JSON.stringify(value));
    window.chrome = {
      storage: {
        local: {
          get: async (key) => (key in store ? { [key]: clone(store[key]) } : {}),
          set: async (patch) => { Object.assign(store, clone(patch)); }
        }
      }
    };
    window.__MOCK_STORE__ = store;
  })();
</script>
<script src="/asset/popup.js"></script>
</body>
</html>`;

const server = createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host || '127.0.0.1'}`);

  try {
    const assetNames = ['content.js', 'popup.js', 'danmaku.js', 'danmaku-hook.js'];
    if (url.pathname.startsWith('/asset/') && assetNames.includes(url.pathname.slice('/asset/'.length))) {
      const file = url.pathname.slice('/asset/'.length);
      const code = await readFile(path.join(distDir, file), 'utf8');
      response.writeHead(200, {
        'Content-Type': 'text/javascript; charset=utf-8',
        'Cache-Control': 'no-store'
      });
      response.end(code);
      return;
    }

    if (url.pathname === '/aweme/v1/web/danmaku/get_v2/') {
      const awemeId = url.searchParams.get('aweme_id') || '123456789';
      response.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
      });
      response.end(
        JSON.stringify({
          status_code: 0,
          data: {
            danmakus: [
              {
                danmaku_id: 'dy1',
                aweme_id: awemeId,
                user_id: '987654321',
                text: '抖音弹幕第一条',
                offset_time: 1200,
                digg_count: 3,
                create_time: 1700000000
              },
              {
                danmaku_id: 'dy2',
                aweme_id: awemeId,
                user_id: '123456789',
                text: '抖音弹幕第二条',
                offset_time: 3400,
                digg_count: 0,
                create_time: 1700000100
              },
              {
                danmaku_id: 'dy3',
                aweme_id: awemeId,
                user_id: '987654321',
                text: '同一个发送者的另一条弹幕',
                offset_time: 5600,
                digg_count: 1,
                create_time: 1700000200
              }
            ]
          }
        })
      );
      return;
    }

    if (url.pathname === '/aweme/v1/web/user/profile/other/') {
      const uid = url.searchParams.get('user_id') || '987654321';
      response.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
      });
      response.end(
        JSON.stringify({
          status_code: 0,
          user: {
            uid,
            sec_uid: `MS4wLjABAAAA_demo_${uid}`,
            nickname: `抖音用户 ${uid}`,
            avatar_thumb: { url_list: [fixtures.biliUser.face] }
          }
        })
      );
      return;
    }

    if (url.pathname === '/favicon.ico') {
      response.writeHead(204);
      response.end();
      return;
    }

    if (url.pathname.startsWith('/video/')) {
      const isDouyin = /^\/video\/\d+/.test(url.pathname);
      response.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store'
      });
      response.end(danmakuHarnessHtml(isDouyin));
      return;
    }

    if (url.pathname === '/popup') {
      response.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store'
      });
      response.end(popupHtml);
      return;
    }

    response.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store'
    });
    response.end(harnessHtml);
  } catch (error) {
    response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end(`预览失败：${error.message}\n\n请先运行 npm run build 生成 dist/`);
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`预览地址（已关联）： http://127.0.0.1:${port}/user/testuser?linked=1`);
  console.log(`预览地址（多平台）： http://127.0.0.1:${port}/user/testuser?linked=1&multi=1`);
  console.log(`预览地址（未关联）： http://127.0.0.1:${port}/user/testuser`);
  console.log(`弹幕预览（抖音）：   http://127.0.0.1:${port}/video/123456789`);
  console.log(`弹幕预览（B站）：    http://127.0.0.1:${port}/video/BV1xx411c7mD`);
  console.log(`管理页预览：         http://127.0.0.1:${port}/popup`);
});
