import { createApp } from 'vue';
import App from './App.vue';
import panelCss from '../content/styles/panel.css?inline';
import danmakuCss from './styles.css?inline';
import { getDanmakuHoverContext } from '../shared/danmaku.js';
import { openPanel, setContext } from './composables/useDanmaku.js';

/**
 * 弹幕发送者内容脚本入口。
 *
 * 与动态面板一样挂在 documentElement 下的独立 Shadow DOM 容器里，
 * 用独立 host id，避免和「跨平台助手」动态面板互相覆盖。
 */
const GUARD_KEY = '__dyDanmakuExtensionLoaded';
const HOST_ID = 'dy-bili-danmaku-host';

const BOUNDARY_EVENTS = [
  'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick',
  'contextmenu', 'wheel', 'touchstart', 'touchmove', 'keydown', 'keyup'
];

function boot() {
  let app = null;
  let host = null;
  let mountPoint = null;

  function bindBoundaryEvents(node) {
    for (const type of BOUNDARY_EVENTS) {
      node.addEventListener(type, (event) => event.stopPropagation(), {
        passive: type === 'wheel' || type === 'touchmove'
      });
    }
  }

  function createHost() {
    host = document.createElement('div');
    host.id = HOST_ID;
    host.style.cssText = [
      'all:initial',
      'position:fixed',
      'inset:0',
      'z-index:2147483645',
      'pointer-events:none',
      'display:block'
    ].join(';');

    const shadow = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = `${panelCss}\n${danmakuCss}`;

    mountPoint = document.createElement('div');
    mountPoint.className = 'dy-bili-root';

    shadow.append(style, mountPoint);
    bindBoundaryEvents(host);
  }

  function mount() {
    if (!host) createHost();
    if (!host.isConnected) document.documentElement.appendChild(host);
    if (app) return;

    app = createApp(App);
    app.mount(mountPoint);
  }

  function unmount() {
    if (app) {
      app.unmount();
      app = null;
    }
    host?.remove();
  }

  function sync() {
    const context = getDanmakuHoverContext(location.href, document);
    setContext(context);

    if (!context) {
      if (app) unmount();
      return;
    }
    mount();
    return context;
  }

  chrome.runtime?.onMessage?.addListener((message, _sender, reply) => {
    if (message?.type !== 'danmaku:open') return;
    const context = sync();
    const canOpen = Boolean(context && !context.feed);
    if (canOpen) openPanel();
    reply({ ok: canOpen });
  });

  setInterval(sync, 600);
  sync();
}

if (!window[GUARD_KEY]) {
  window[GUARD_KEY] = true;
  boot();
}
