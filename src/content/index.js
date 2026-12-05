import { createApp } from 'vue';
import App from './App.vue';
import panelCss from './styles/panel.css?inline';
import { getProfile } from './lib/profile.js';
import { clearProfile, setProfile } from './composables/usePanel.js';

/**
 * 内容脚本入口。
 *
 * 抖音是 SPA：入口和面板都挂在 documentElement 下的一个 Shadow DOM 容器里，
 * 用定时器 + MutationObserver 跟着路由走。Vue 只负责渲染 Shadow DOM 内部，
 * 样式和作用域都隔离在扩展自己的容器里。
 */
const GUARD_KEY = '__dyBiliExtensionLoaded';
const HOST_ID = 'dy-bili-panel-host';

const BOUNDARY_EVENTS = [
  'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick',
  'contextmenu', 'wheel', 'touchstart', 'touchmove', 'keydown', 'keyup'
];

function boot() {
  let app = null;
  let host = null;
  let mountPoint = null;
  let lastHref = location.href;
  let injectTimer = null;

  function bindBoundaryEvents(node) {
    // 抽屉是非模态浮层：只拦截发生在抽屉内部的事件，避免抖音的全局监听器响应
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
      'z-index:2147483646',
      'pointer-events:none',
      'display:block'
    ].join(';');

    const shadow = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = panelCss;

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
    const profile = getProfile();

    if (!profile) {
      if (app) unmount();
      clearProfile();
      return;
    }

    setProfile(profile);
    mount();
  }

  // 抖音重渲染页面时宿主节点可能被一起删掉，兜底重新挂载
  const observer = new MutationObserver(() => {
    if (injectTimer) return;
    injectTimer = setTimeout(() => {
      injectTimer = null;
      if (getProfile()) mount();
    }, 200);
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });

  // 定时器兜底处理 SPA 路由切换（抖音改版也不会影响）
  setInterval(() => {
    if (location.href !== lastHref) {
      lastHref = location.href;
      sync();
      return;
    }
    if (getProfile() && (!host || !host.isConnected)) mount();
  }, 800);

  sync();
}

// 同一页面被注入两次时（例如扩展重载后再次执行）只初始化一次
if (!window[GUARD_KEY]) {
  window[GUARD_KEY] = true;
  boot();
}
