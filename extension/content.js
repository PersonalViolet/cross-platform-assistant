'use strict';

(() => {
  if (window.__dyBiliExtensionLoaded) return;
  window.__dyBiliExtensionLoaded = true;

  const BTN_ID = 'dy-bili-open-btn';
  const FLOAT_BTN_ID = 'dy-bili-floating-btn';
  const HOST_ID = 'dy-bili-panel-host';
  const MAP_KEY = 'dyBiliMap';
  const PROFILE_RE = /^\/user\/([^/?#]+)/;
  const FLOAT_DELAY_MS = 6000;

  const ICON = {
    tv: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="8" width="18" height="12" rx="3" stroke="currentColor" stroke-width="1.8"/><path d="M8.5 4l3.5 4 3.5-4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M10.6 12.1l3.6 1.9-3.6 1.9v-3.8z" fill="currentColor"/></svg>`,
    close: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>`,
    refresh: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.34 5.66" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M20 5v6h-6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    link: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M10 13.5a4.5 4.5 0 0 0 6.36 0l2.12-2.12a4.5 4.5 0 0 0-6.36-6.36l-1.2 1.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M14 10.5a4.5 4.5 0 0 0-6.36 0l-2.12 2.12a4.5 4.5 0 0 0 6.36 6.36l1.2-1.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`,
    play: `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5-11-6.5z"/></svg>`,
    like: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7 10v10H4a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1h3zm0 0l4-6.5c.4-.4 1-.5 1.5-.2.7.4 1 1.2.8 1.9L12 9h5.5A2.5 2.5 0 0 1 20 11.5v.3l-1.6 6A2.5 2.5 0 0 1 16 20H7" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>`,
    comment: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20 11.5a7.5 7.5 0 0 1-10.9 6.7L4 20l1.6-4.7A7.5 7.5 0 1 1 20 11.5z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>`,
    forward: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 8h11a4 4 0 0 1 4 4v1" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M6.5 5.5L4 8l2.5 2.5M19 16h-5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    empty: `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="8" width="18" height="12" rx="3" stroke="currentColor" stroke-width="1.6"/><path d="M8.5 4l3.5 4 3.5-4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 14h6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
    error: `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.6"/><path d="M12 7.5v5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="16.3" r="1.1" fill="currentColor"/></svg>`
  };

  const SHADOW_CSS = `
    :host { all: initial; }
    *, *::before, *::after { box-sizing: border-box; }
    .drawer {
      --bg: #161823;
      --card: #212331;
      --card-hover: #262838;
      --line: rgba(255, 255, 255, 0.07);
      --text: #f2f3f7;
      --muted: #8b8f9c;
      --red: #fe2c55;
      --red-soft: rgba(254, 44, 85, 0.12);
      position: absolute;
      top: 0;
      right: 0;
      bottom: 0;
      width: min(440px, 100vw);
      display: flex;
      flex-direction: column;
      background: var(--bg);
      color: var(--text);
      border-left: 1px solid var(--line);
      box-shadow: -18px 0 48px rgba(0, 0, 0, 0.45);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
      visibility: hidden;
      opacity: 0;
      transform: translateX(100%);
      transition: transform 0.3s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.2s ease, visibility 0s linear 0.3s;
      overflow: hidden;
      pointer-events: auto;
      overscroll-behavior: contain;
    }
    .drawer:not(.open) { pointer-events: none; }
    .drawer.open {
      visibility: visible;
      opacity: 1;
      transform: none;
      transition: transform 0.3s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.2s ease, visibility 0s;
    }
    .head {
      flex: 0 0 auto;
      padding: 17px 16px 12px;
      background: linear-gradient(180deg, rgba(254, 44, 85, 0.09), rgba(22, 24, 35, 0));
      border-bottom: 1px solid var(--line);
    }
    .head-top { display: flex; align-items: center; gap: 8px; }
    .brand { display: flex; align-items: center; gap: 8px; font-size: 17px; font-weight: 600; letter-spacing: 0.2px; }
    .brand-icon {
      width: 27px; height: 27px; border-radius: 8px; flex: 0 0 auto;
      background: var(--red); color: #fff; display: grid; place-items: center;
      box-shadow: 0 4px 12px rgba(254, 44, 85, 0.3);
    }
    .spacer { flex: 1 1 auto; }
    .icon-btn {
      width: 30px; height: 30px; flex: 0 0 auto; border: 0; border-radius: 8px;
      background: transparent; color: var(--muted); display: grid; place-items: center;
      cursor: pointer; transition: background 0.15s ease, color 0.15s ease;
    }
    .icon-btn:hover { background: rgba(255, 255, 255, 0.08); color: #fff; }
    .icon-btn[hidden] { display: none; }
    .icon-btn.is-loading svg { animation: spin 0.9s linear infinite; }
    @keyframes spin { to { transform: rotate(360deg); } }
    .creator { display: flex; align-items: center; gap: 10px; margin-top: 14px; }
    .creator[hidden] { display: none; }
    .avatar {
      width: 38px; height: 38px; border-radius: 50%; object-fit: cover; flex: 0 0 auto;
      background: #2a2c3a; border: 1px solid rgba(255, 255, 255, 0.1);
    }
    .avatar[hidden] { display: none; }
    .creator-info { min-width: 0; }
    .creator-name { font-size: 14px; font-weight: 600; color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .creator-link {
      display: inline-block; margin-top: 2px; font-size: 12px; color: var(--muted);
      text-decoration: none; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .creator-link:hover { color: var(--red); }
    .body {
      flex: 1 1 auto; overflow-y: auto; overflow-x: hidden; padding: 14px 16px 20px;
      scrollbar-width: thin; scrollbar-color: #3a3c4a transparent;
      overscroll-behavior: contain;
    }
    .body::-webkit-scrollbar { width: 6px; }
    .body::-webkit-scrollbar-thumb { background: #3a3c4a; border-radius: 3px; }
    .foot {
      flex: 0 0 auto; padding: 9px 16px; border-top: 1px solid var(--line);
      font-size: 11px; color: #5d616d; text-align: center; letter-spacing: 0.2px;
    }
    .card {
      background: var(--card); border: 1px solid var(--line); border-radius: 12px;
      padding: 14px; margin-bottom: 12px;
      transition: border-color 0.2s ease, background 0.2s ease;
    }
    .card:hover { border-color: rgba(254, 44, 85, 0.28); background: var(--card-hover); }
    .meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 9px; }
    .tag {
      font-size: 11px; line-height: 1; padding: 4px 7px; border-radius: 5px;
      color: var(--red); background: var(--red-soft); font-weight: 500;
    }
    .time { font-size: 12px; color: var(--muted); }
    .topic { font-size: 12px; color: #7f9fd8; }
    .card-title { font-size: 15px; font-weight: 600; line-height: 1.45; color: var(--text); margin-bottom: 6px; word-break: break-word; }
    .text { font-size: 14px; line-height: 1.65; color: #dfe1e8; white-space: pre-wrap; word-break: break-word; }
    .title-gap { height: 8px; }
    .imgs { display: grid; gap: 6px; margin-top: 10px; }
    .imgs[data-count="1"] { grid-template-columns: 1fr; }
    .imgs[data-count="2"] { grid-template-columns: repeat(2, 1fr); }
    .imgs[data-count="3"] { grid-template-columns: repeat(3, 1fr); }
    .imgs[data-count="4"] { grid-template-columns: repeat(2, 1fr); }
    .imgs[data-count="5"], .imgs[data-count="6"], .imgs[data-count="7"], .imgs[data-count="8"], .imgs[data-count="9"] {
      grid-template-columns: repeat(3, 1fr);
    }
    .card-img {
      width: 100%; height: 105px; object-fit: cover; border-radius: 8px;
      background: #2a2c39; cursor: zoom-in; display: block; transition: filter 0.2s ease;
    }
    .card-img:hover { filter: brightness(1.12); }
    .imgs[data-count="1"] .card-img { height: auto; max-height: 380px; object-fit: contain; background: #0f1018; }
    .imgs[data-count="2"] .card-img { height: 150px; }
    .video {
      display: block; margin-top: 10px; border-radius: 10px; overflow: hidden;
      background: #181a25; border: 1px solid var(--line); text-decoration: none; color: inherit;
    }
    .video:hover { border-color: rgba(254, 44, 85, 0.3); }
    .video-cover { position: relative; aspect-ratio: 16 / 9; background: #0f1018; overflow: hidden; }
    .video-cover img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .duration {
      position: absolute; right: 8px; bottom: 8px; padding: 1px 5px; border-radius: 4px;
      background: rgba(0, 0, 0, 0.72); color: #fff; font-size: 11px; line-height: 1.5;
    }
    .play {
      position: absolute; inset: 0; display: grid; place-items: center; color: #fff;
    }
    .play span {
      width: 42px; height: 42px; border-radius: 50%; display: grid; place-items: center;
      background: rgba(0, 0, 0, 0.45); backdrop-filter: blur(2px);
    }
    .live-badge {
      position: absolute; left: 8px; top: 8px; padding: 2px 7px; border-radius: 5px;
      background: var(--red); color: #fff; font-size: 11px; font-weight: 600; line-height: 1.5;
    }
    .video-info { padding: 10px 11px 11px; }
    .video-title {
      font-size: 14px; line-height: 1.45; font-weight: 500; color: var(--text);
      display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; word-break: break-word;
    }
    .video-meta { margin-top: 5px; font-size: 12px; color: var(--muted); display: flex; gap: 12px; }
    .article-cover {
      width: 100%; max-height: 240px; object-fit: cover; border-radius: 9px; margin-top: 10px;
      background: #0f1018; display: block;
    }
    .linkcard {
      display: flex; gap: 10px; padding: 9px; margin-top: 10px;
      background: #181a25; border: 1px solid var(--line); border-radius: 9px;
      text-decoration: none; color: inherit;
    }
    .linkcard:hover { border-color: rgba(254, 44, 85, 0.3); }
    .linkcard img { width: 68px; height: 50px; border-radius: 6px; object-fit: cover; background: #2a2c39; flex: 0 0 auto; }
    .linkcard-text { min-width: 0; display: flex; flex-direction: column; justify-content: center; gap: 3px; }
    .linkcard-title { font-size: 13px; line-height: 1.45; color: var(--text); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; word-break: break-word; }
    .linkcard-desc { font-size: 11px; color: var(--muted); }
    .orig {
      margin-top: 10px; padding: 11px; border-radius: 9px;
      background: rgba(255, 255, 255, 0.035); border: 1px solid rgba(255, 255, 255, 0.07);
    }
    .orig-head { font-size: 12px; color: #a9adba; margin-bottom: 6px; }
    .orig .text { font-size: 13px; color: #d3d6df; }
    .orig .imgs { margin-top: 8px; }
    .orig .card-img { height: 78px; }
    .orig .imgs[data-count="1"] .card-img { height: auto; max-height: 260px; }
    .orig-empty { margin-top: 10px; padding: 10px 11px; border-radius: 9px; background: rgba(255, 255, 255, 0.035); color: var(--muted); font-size: 12px; }
    .stats { display: flex; align-items: center; gap: 15px; margin-top: 12px; font-size: 12px; color: var(--muted); }
    .stat { display: inline-flex; align-items: center; gap: 4px; }
    .stat svg { opacity: 0.8; }
    .open-link { margin-left: auto; color: var(--muted); text-decoration: none; font-size: 12px; white-space: nowrap; }
    .open-link:hover { color: var(--red); }
    .more {
      width: 100%; height: 40px; border-radius: 10px; border: 1px solid var(--line);
      background: rgba(255, 255, 255, 0.04); color: var(--text); font-size: 13px;
      cursor: pointer; transition: border-color 0.2s ease, color 0.2s ease;
    }
    .more:hover { border-color: rgba(254, 44, 85, 0.35); color: var(--red); }
    .more:disabled { opacity: 0.55; cursor: default; }
    .end { padding: 14px 0 2px; text-align: center; font-size: 12px; color: #5d616d; }
    .inline-error {
      margin-top: 10px; padding: 9px 11px; border-radius: 9px;
      background: rgba(254, 44, 85, 0.08); color: #ff8fa0; font-size: 12px; line-height: 1.6;
    }
    .setup { padding: 24px 6px 8px; text-align: center; }
    .setup-art {
      width: 64px; height: 64px; margin: 0 auto 16px; border-radius: 20px;
      background: linear-gradient(145deg, #fe2c55, #ff6c87); color: #fff;
      display: grid; place-items: center; box-shadow: 0 12px 30px rgba(254, 44, 85, 0.28);
    }
    .setup h3 { font-size: 17px; font-weight: 600; color: var(--text); margin: 0 0 8px; }
    .setup p { font-size: 13px; line-height: 1.75; color: var(--muted); margin: 0 0 18px; }
    .setup code { color: #ffb3c1; background: rgba(254, 44, 85, 0.1); padding: 2px 5px; border-radius: 4px; font-family: ui-monospace, SFMono-Regular, Consolas, monospace; }
    .uid-form { display: flex; gap: 8px; }
    .uid-input {
      flex: 1 1 auto; min-width: 0; height: 42px; border-radius: 10px;
      border: 1px solid rgba(255, 255, 255, 0.1); background: #0f1018; color: #fff;
      padding: 0 12px; font-size: 14px; outline: none; transition: border-color 0.2s ease, box-shadow 0.2s ease;
    }
    .uid-input::placeholder { color: #5f6470; }
    .uid-input:focus { border-color: rgba(254, 44, 85, 0.65); box-shadow: 0 0 0 3px rgba(254, 44, 85, 0.12); }
    .primary {
      height: 42px; padding: 0 16px; border: 0; border-radius: 10px; flex: 0 0 auto;
      background: var(--red); color: #fff; font-size: 14px; font-weight: 600;
      cursor: pointer; transition: background 0.2s ease; white-space: nowrap;
    }
    .primary:hover { background: #ff4468; }
    .primary:disabled { opacity: 0.6; cursor: default; }
    .setup-err {
      margin-top: 10px; font-size: 12px; color: #ff8fa0; text-align: left;
      background: rgba(254, 44, 85, 0.08); border-radius: 8px; padding: 8px 10px;
      white-space: pre-wrap; line-height: 1.6;
    }
    .setup-err[hidden] { display: none; }
    .setup-link { display: inline-block; margin-top: 16px; font-size: 12px; color: var(--muted); text-decoration: none; }
    .setup-link:hover { color: var(--red); }
    .setup-tip { margin-top: 18px; font-size: 12px; color: #5d616d; line-height: 1.65; text-align: left; }
    .ghost {
      margin-top: 10px; height: 38px; padding: 0 14px; border-radius: 9px;
      border: 1px solid var(--line); background: transparent; color: var(--muted);
      font-size: 12px; cursor: pointer; transition: color 0.2s ease, border-color 0.2s ease;
    }
    .ghost:hover { color: #ff8fa0; border-color: rgba(254, 44, 85, 0.35); }
    .state { text-align: center; padding: 54px 12px 20px; }
    .state-art {
      width: 64px; height: 64px; margin: 0 auto 16px; border-radius: 20px;
      background: rgba(255, 255, 255, 0.05); color: #5f6470; display: grid; place-items: center;
    }
    .state h3 { font-size: 16px; font-weight: 600; color: var(--text); margin: 0 0 8px; }
    .state p { font-size: 13px; line-height: 1.7; color: var(--muted); margin: 0 auto; max-width: 300px; white-space: pre-wrap; }
    .state-actions { display: flex; gap: 10px; justify-content: center; margin-top: 18px; flex-wrap: wrap; }
    .state-actions .primary, .state-actions .ghost { height: 38px; margin-top: 0; }
    .skel { pointer-events: none; }
    .sk-line {
      height: 12px; border-radius: 6px; margin-bottom: 9px;
      background: linear-gradient(90deg, #242634 25%, #2c2e3e 37%, #242634 63%);
      background-size: 400% 100%; animation: shimmer 1.4s ease infinite;
    }
    .sk-tag { width: 54px; height: 18px; }
    .sk-title { width: 72%; height: 15px; }
    .sk-text { width: 100%; }
    .sk-text.short { width: 58%; }
    .sk-block { height: 112px; border-radius: 9px; background: #242634; margin-top: 10px; }
    @keyframes shimmer { 0% { background-position: 100% 50%; } 100% { background-position: 0 50%; } }
    .lightbox {
      position: absolute; inset: 0; z-index: 20; background: rgba(8, 9, 14, 0.94);
      display: flex; align-items: center; justify-content: center; padding: 22px;
    }
    .lightbox[hidden] { display: none; }
    .lightbox img { max-width: 100%; max-height: 100%; object-fit: contain; border-radius: 6px; }
    .lightbox-close {
      position: absolute; top: 14px; right: 14px; width: 34px; height: 34px;
      border: 0; border-radius: 9px; background: rgba(255, 255, 255, 0.12); color: #fff;
      display: grid; place-items: center; cursor: pointer;
    }
    .lightbox-close:hover { background: rgba(255, 255, 255, 0.22); }
  `;

  const SHADOW_HTML = `
    <div class="drawer" id="drawer" role="dialog" aria-label="B站动态" aria-hidden="true">
      <header class="head">
        <div class="head-top">
          <div class="brand">
            <span class="brand-icon">${ICON.tv}</span>
            <span>Bilibili</span>
          </div>
          <div class="spacer"></div>
          <button class="icon-btn" id="refreshBtn" type="button" title="刷新" aria-label="刷新" hidden>${ICON.refresh}</button>
          <button class="icon-btn" id="editBtn" type="button" title="关联设置" aria-label="关联设置" hidden>${ICON.link}</button>
          <button class="icon-btn" id="closeBtn" type="button" title="关闭 (Esc)" aria-label="关闭">${ICON.close}</button>
        </div>
        <div class="creator" id="creator" hidden>
          <img class="avatar" id="creatorAvatar" alt="" referrerpolicy="no-referrer" hidden>
          <div class="creator-info">
            <div class="creator-name" id="creatorName"></div>
            <a class="creator-link" id="creatorLink" href="#" target="_blank" rel="noopener noreferrer"></a>
          </div>
        </div>
      </header>
      <div class="body" id="body"></div>
      <footer class="foot">数据来自 B 站公开动态 · 仅保存在本机</footer>
      <div class="lightbox" id="lightbox" hidden>
        <img id="lightboxImg" alt="动态大图" referrerpolicy="no-referrer">
        <button class="lightbox-close" id="lightboxClose" type="button" title="关闭" aria-label="关闭">${ICON.close}</button>
      </div>
    </div>
  `;

  const state = {
    secUid: null,
    nickname: '',
    mapping: null,
    biliAuthor: null,
    items: [],
    offset: '',
    hasMore: false,
    loading: false,
    loadingMore: false,
    loadedSecUid: null,
    reqSeq: 0,
    profileSince: 0
  };

  let ui = null;
  let floatTimer = null;
  let lastHref = location.href;

  // -------------------------------------------------------------------------
  // 基础工具
  // -------------------------------------------------------------------------

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function svgSpan(html) {
    const span = document.createElement('span');
    span.innerHTML = html;
    return span.firstElementChild;
  }

  function formatCount(value) {
    const n = Number(value) || 0;
    if (n >= 100000000) return `${(n / 100000000).toFixed(1).replace(/\.0$/, '')}亿`;
    if (n >= 10000) return `${(n / 10000).toFixed(1).replace(/\.0$/, '')}万`;
    return String(n);
  }

  function getProfile() {
    const match = location.pathname.match(PROFILE_RE);
    if (!match) return null;
    const secUid = decodeURIComponent(match[1]);
    let nickname = document.title || '';
    nickname = nickname.split('的抖音')[0].split(' - 抖音')[0].trim();
    if (!nickname || nickname === '抖音') nickname = '这位博主';
    return { secUid, nickname };
  }

  async function readMap() {
    try {
      const stored = await chrome.storage.local.get(MAP_KEY);
      return stored[MAP_KEY] && typeof stored[MAP_KEY] === 'object' ? stored[MAP_KEY] : {};
    } catch {
      return {};
    }
  }

  async function saveMapping(secUid, uid) {
    const map = await readMap();
    map[secUid] = { uid: String(uid), updatedAt: Date.now() };
    await chrome.storage.local.set({ [MAP_KEY]: map });
  }

  async function deleteMapping(secUid) {
    const map = await readMap();
    delete map[secUid];
    await chrome.storage.local.set({ [MAP_KEY]: map });
  }

  async function loadMapping(secUid) {
    const map = await readMap();
    return map[secUid]?.uid ? { uid: String(map[secUid].uid) } : null;
  }

  function feedError(kind, message) {
    const error = new Error(message || '加载失败');
    error.kind = kind || 'UNKNOWN';
    return error;
  }

  async function requestFeed(uid, offset = '', force = false) {
    let response;
    try {
      response = await chrome.runtime.sendMessage({
        type: 'bili:feed',
        uid: String(uid),
        offset: offset ? String(offset) : '',
        force: Boolean(force)
      });
    } catch (error) {
      const text = String(error?.message || '');
      if (/context invalidated|Receiving end does not exist/i.test(text)) {
        throw feedError('EXT_GONE', '扩展已更新，请刷新抖音页面');
      }
      throw feedError('NETWORK', '扩展后台没有响应');
    }

    if (!response) throw feedError('EXT_GONE', '扩展后台没有响应');
    if (!response.ok) {
      throw feedError(response.error?.kind, response.error?.message);
    }
    return response.data;
  }

  function friendlyMessage(error) {
    const kind = error?.kind;
    switch (kind) {
      case 'RISK':
        return 'B站风控拦截了本次请求。稍等几秒再试通常可以恢复；如果反复失败，可以先去 bilibili.com 登录或随便逛一下再回来。';
      case 'NOT_FOUND':
        return '没有找到这个 B 站账号，请检查 UID 是否正确。';
      case 'BAD_UID':
        return 'UID 只能是纯数字，请重新输入。';
      case 'NETWORK':
        return '网络请求失败，请检查网络后重试。';
      case 'EXT_GONE':
        return '扩展上下文已失效，请刷新抖音页面后再试。';
      default:
        return '加载失败，请稍后重试。';
    }
  }

  // -------------------------------------------------------------------------
  // 注入入口按钮
  // -------------------------------------------------------------------------

  function inlineButtonCss() {
    return [
      'display:inline-flex',
      'align-items:center',
      'justify-content:center',
      'height:33px',
      'min-width:88px',
      'padding:0 16px',
      'margin:0 8px 0 0',
      'border:0',
      'border-radius:12px',
      'background:rgba(255,255,255,0.35)',
      'color:#fff',
      'font-family:inherit',
      'font-size:14px',
      'font-weight:500',
      'line-height:1',
      'letter-spacing:0',
      'cursor:pointer',
      'white-space:nowrap',
      'flex:0 0 auto',
      'position:relative',
      'overflow:visible',
      'box-sizing:border-box',
      'vertical-align:middle',
      'transition:background .2s ease, transform .1s ease'
    ].join(';');
  }

  function createDot() {
    const dot = document.createElement('span');
    dot.className = 'dy-bili-map-dot';
    dot.style.cssText = [
      'position:absolute',
      'top:5px',
      'right:9px',
      'width:6px',
      'height:6px',
      'border-radius:50%',
      'background:#fe2c55',
      'box-shadow:0 0 0 2px rgba(22,24,35,.55)',
      'display:none',
      'pointer-events:none'
    ].join(';');
    return dot;
  }

  function createInlineButton() {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = BTN_ID;
    btn.textContent = 'Bilibili';
    btn.title = '查看该博主关联的 B 站动态';
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.setAttribute('aria-expanded', 'false');
    btn.style.cssText = inlineButtonCss();
    btn.appendChild(createDot());
    btn.addEventListener('mouseenter', () => {
      btn.style.background = 'rgba(255,255,255,0.48)';
    });
    btn.addEventListener('mouseleave', () => {
      btn.style.background = 'rgba(255,255,255,0.35)';
    });
    btn.addEventListener('mousedown', () => {
      btn.style.transform = 'scale(0.97)';
    });
    btn.addEventListener('mouseup', () => {
      btn.style.transform = '';
    });
    btn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      openPanel();
    });
    return btn;
  }

  function createFloatingButton() {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = FLOAT_BTN_ID;
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.innerHTML = `${ICON.tv}<span>Bilibili</span>`;
    btn.style.cssText = [
      'position:fixed',
      'right:24px',
      'bottom:96px',
      'z-index:2147483000',
      'height:44px',
      'padding:0 18px',
      'border:0',
      'border-radius:22px',
      'background:#fe2c55',
      'color:#fff',
      'font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif',
      'font-size:14px',
      'font-weight:600',
      'display:inline-flex',
      'align-items:center',
      'gap:6px',
      'cursor:pointer',
      'box-shadow:0 10px 28px rgba(254,44,85,.38)',
      'transition:transform .15s ease, box-shadow .15s ease'
    ].join(';');
    btn.addEventListener('mouseenter', () => {
      btn.style.transform = 'translateY(-2px)';
      btn.style.boxShadow = '0 14px 32px rgba(254,44,85,.48)';
    });
    btn.addEventListener('mouseleave', () => {
      btn.style.transform = '';
      btn.style.boxShadow = '0 10px 28px rgba(254,44,85,.38)';
    });
    btn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      openPanel();
    });
    return btn;
  }

  function findAnchorRow() {
    const infos = Array.from(document.querySelectorAll('[data-e2e="user-info"]'));
    const visibleInfos = infos.filter((node) => node.getBoundingClientRect().width > 0);
    const scopes = visibleInfos.length ? visibleInfos : infos;

    // 未关注/自己的主页等情况下没有关注按钮，回退到同一头部里的操作按钮
    const texts = new Set(['私信', '关注', '已关注', '回关', '编辑资料']);

    for (const scope of scopes) {
      const followButtons = Array.from(
        scope.querySelectorAll('button[data-e2e="user-info-follow-btn"]')
      );
      const follow = followButtons.find((button) => button.getBoundingClientRect().width > 0);
      if (follow?.parentElement) return follow.parentElement;

      const buttons = Array.from(scope.querySelectorAll('button'));
      for (const button of buttons) {
        if (texts.has(button.textContent.trim()) && button.getBoundingClientRect().width > 0) {
          const row = button.parentElement;
          if (row && row.querySelectorAll('button').length >= 1) return row;
        }
      }
    }
    return null;
  }

  function removeFloating() {
    document.getElementById(FLOAT_BTN_ID)?.remove();
    if (floatTimer) {
      clearTimeout(floatTimer);
      floatTimer = null;
    }
  }

  function removeAllButtons() {
    document.getElementById(BTN_ID)?.remove();
    removeFloating();
  }

  function updateInjectedButtonState() {
    const dot = document.querySelector(`#${BTN_ID} .dy-bili-map-dot`);
    if (dot) dot.style.display = state.mapping ? 'block' : 'none';
    const btn = document.getElementById(BTN_ID);
    if (btn) btn.style.background = 'rgba(255,255,255,0.35)';
  }

  function injectInline(row) {
    if (document.getElementById(BTN_ID)) return;
    const btn = createInlineButton();
    row.appendChild(btn);
    updateInjectedButtonState();
    requestAnimationFrame(() => {
      if (!btn.isConnected) return;
      const overflow = row.scrollWidth > row.clientWidth + 2;
      if (overflow) {
        btn.remove();
        injectFloating();
      }
    });
  }

  function injectFloating() {
    if (document.getElementById(FLOAT_BTN_ID) || document.getElementById(BTN_ID)) return;
    const profile = getProfile();
    if (!profile) return;
    const btn = createFloatingButton();
    document.body.appendChild(btn);
  }

  function tryInject() {
    const profile = getProfile();
    if (!profile) {
      removeAllButtons();
      return;
    }

    const row = findAnchorRow();
    if (row) {
      if (document.getElementById(BTN_ID)) return;
      // 头部渲染较晚时可能先出现浮动入口，等真正锚点出现后换回内联按钮
      removeFloating();
      injectInline(row);
      return;
    }

    if (document.getElementById(BTN_ID) || document.getElementById(FLOAT_BTN_ID)) return;
    if (Date.now() - state.profileSince > FLOAT_DELAY_MS) {
      injectFloating();
    }
  }

  function handleRouteChange() {
    const href = location.href;
    if (href === lastHref) return;
    lastHref = href;

    const profile = getProfile();
    if (!profile) {
      state.secUid = null;
      closePanel();
      removeAllButtons();
      return;
    }

    if (state.secUid !== profile.secUid) {
      closePanel();
      state.secUid = profile.secUid;
      state.nickname = profile.nickname;
      state.mapping = null;
      state.biliAuthor = null;
      state.items = [];
      state.offset = '';
      state.hasMore = false;
      state.loadedSecUid = null;
      state.reqSeq += 1;
      state.profileSince = Date.now();
      removeAllButtons();
      tryInject();
      scheduleFallback();
    } else {
      tryInject();
    }
  }

  function scheduleFallback() {
    removeFloating();
    if (floatTimer) clearTimeout(floatTimer);
    if (!getProfile()) return;
    const secUid = state.secUid;
    floatTimer = setTimeout(() => {
      if (state.secUid === secUid && getProfile() && !document.getElementById(BTN_ID)) {
        injectFloating();
      }
    }, FLOAT_DELAY_MS);
  }

  // -------------------------------------------------------------------------
  // 抽屉 UI
  // -------------------------------------------------------------------------

  function ensureUI() {
    if (ui) return ui;

    const host = document.createElement('div');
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
    style.textContent = SHADOW_CSS;
    const wrapper = document.createElement('div');
    wrapper.innerHTML = SHADOW_HTML;
    shadow.append(style, wrapper);

    document.documentElement.appendChild(host);

    // 抽屉是非模态浮层：只拦截发生在抽屉内部的事件，避免抖音的全局监听器响应
    const boundaryEvents = [
      'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick',
      'contextmenu', 'wheel', 'touchstart', 'touchmove'
    ];
    for (const type of boundaryEvents) {
      host.addEventListener(type, (event) => event.stopPropagation(), {
        passive: type === 'wheel' || type === 'touchmove'
      });
    }

    ui = {
      host,
      shadow,
      drawer: shadow.getElementById('drawer'),
      body: shadow.getElementById('body'),
      creator: shadow.getElementById('creator'),
      creatorAvatar: shadow.getElementById('creatorAvatar'),
      creatorName: shadow.getElementById('creatorName'),
      creatorLink: shadow.getElementById('creatorLink'),
      refreshBtn: shadow.getElementById('refreshBtn'),
      editBtn: shadow.getElementById('editBtn'),
      closeBtn: shadow.getElementById('closeBtn'),
      lightbox: shadow.getElementById('lightbox'),
      lightboxImg: shadow.getElementById('lightboxImg'),
      lightboxClose: shadow.getElementById('lightboxClose')
    };

    ui.closeBtn.addEventListener('click', closePanel);
    ui.refreshBtn.addEventListener('click', () => {
      if (state.mapping) loadFeed({ force: true });
    });
    ui.editBtn.addEventListener('click', () => renderSetup({ editing: true }));
    ui.lightbox.addEventListener('click', closeLightbox);
    ui.lightboxClose.addEventListener('click', (event) => {
      event.stopPropagation();
      closeLightbox();
    });

    ui.body.addEventListener('submit', (event) => {
      const form = event.target?.closest?.('.js-uid-form');
      if (!form) return;
      event.preventDefault();
      handleSetupSubmit(form);
    });

    ui.body.addEventListener('click', (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;

      if (target.closest('.js-more')) {
        loadMore();
        return;
      }
      if (target.closest('.js-retry')) {
        if (state.mapping) loadFeed({ force: true });
        return;
      }
      if (target.closest('.js-edit') || target.closest('.js-change')) {
        renderSetup({ editing: Boolean(state.mapping) });
        return;
      }
      if (target.closest('.js-back')) {
        if (state.items.length) renderList();
        else if (state.mapping) loadFeed();
        return;
      }
      if (target.closest('.js-unlink')) {
        unlinkAccount();
        return;
      }

      const img = target.closest('.card-img');
      if (img && img.dataset.full) openLightbox(img.dataset.full);
    });

    return ui;
  }

  function setHeaderMode(mode) {
    const hasMapping = Boolean(state.mapping);
    ui.creator.hidden = !hasMapping || mode === 'setup';
    ui.refreshBtn.hidden = !hasMapping;
    ui.editBtn.hidden = !hasMapping;
  }

  function updateCreator() {
    if (!state.mapping) return;
    const uid = state.mapping.uid;
    const name = state.biliAuthor?.name;
    const face = state.biliAuthor?.face;

    ui.creatorName.textContent = name || `B站账号 · UID ${uid}`;
    if (face) {
      ui.creatorAvatar.src = face;
      ui.creatorAvatar.hidden = false;
    } else {
      ui.creatorAvatar.removeAttribute('src');
      ui.creatorAvatar.hidden = true;
    }
    ui.creatorLink.href = `https://space.bilibili.com/${uid}`;
    ui.creatorLink.textContent = `space.bilibili.com/${uid} ↗`;
    ui.creator.hidden = false;
    ui.refreshBtn.hidden = false;
    ui.editBtn.hidden = false;
  }

  function setRefreshBusy(busy) {
    ui.refreshBtn.classList.toggle('is-loading', busy);
    ui.refreshBtn.disabled = busy;
  }

  async function openPanel() {
    const profile = getProfile();
    if (!profile) return;

    const button = document.getElementById(BTN_ID);
    if (button) button.setAttribute('aria-expanded', 'true');
    const floating = document.getElementById(FLOAT_BTN_ID);
    if (floating) floating.style.display = 'none';

    ensureUI();
    ui.drawer.classList.add('open');
    ui.drawer.setAttribute('aria-hidden', 'false');

    state.secUid = profile.secUid;
    state.nickname = profile.nickname;

    const mapping = await loadMapping(profile.secUid);
    if (state.secUid !== profile.secUid) return;

    state.mapping = mapping;
    updateInjectedButtonState();

    if (!mapping) {
      renderSetup();
      return;
    }

    if (state.loadedSecUid === profile.secUid && state.items.length) {
      renderList();
      return;
    }

    loadFeed();
  }

  function closePanel() {
    if (!ui) return;
    ui.drawer.classList.remove('open');
    ui.drawer.setAttribute('aria-hidden', 'true');
    closeLightbox();
    const button = document.getElementById(BTN_ID);
    if (button) button.setAttribute('aria-expanded', 'false');
    const floating = document.getElementById(FLOAT_BTN_ID);
    if (floating) floating.style.display = '';
    state.reqSeq += 1;
    state.loading = false;
    state.loadingMore = false;
  }

  function openLightbox(src) {
    if (!ui || !src) return;
    ui.lightboxImg.src = src;
    ui.lightbox.hidden = false;
  }

  function closeLightbox() {
    if (!ui || ui.lightbox.hidden) return;
    ui.lightbox.hidden = true;
    ui.lightboxImg.removeAttribute('src');
    if (ui.lightboxImg) ui.lightboxImg.src = '';
  }

  function renderSkeleton() {
    setHeaderMode('feed');
    updateCreator();
    setRefreshBusy(true);

    const fragment = document.createDocumentFragment();
    for (let i = 0; i < 3; i += 1) {
      const card = el('div', 'card skel');
      card.appendChild(el('div', 'sk-line sk-tag'));
      card.appendChild(el('div', 'sk-line sk-title'));
      card.appendChild(el('div', 'sk-line sk-text'));
      card.appendChild(el('div', 'sk-line sk-text short'));
      if (i === 0) card.appendChild(el('div', 'sk-block'));
      fragment.appendChild(card);
    }
    ui.body.replaceChildren(fragment);
  }

  function renderSetup({ editing = false } = {}) {
    setHeaderMode('setup');
    setRefreshBusy(false);
    ui.creator.hidden = true;

    const wrap = el('div', 'setup');
    const art = el('div', 'setup-art');
    art.innerHTML = ICON.tv;
    wrap.appendChild(art);

    const heading = el('h3', '', editing ? '更换关联的 B 站账号' : '关联这位博主的 B 站账号');
    wrap.appendChild(heading);

    const intro = el(
      'p',
      '',
      `抖音与 B 站的博主由你手动关联，扩展不会自动推测。为「${state.nickname}」填入对应的 B 站 UID 即可。`
    );
    wrap.appendChild(intro);

    const form = el('form', 'uid-form js-uid-form');
    const input = el('input', 'uid-input');
    input.type = 'text';
    input.inputMode = 'numeric';
    input.autocomplete = 'off';
    input.placeholder = 'B 站 UID，如 546195';
    input.maxLength = 20;
    input.setAttribute('aria-label', 'B站 UID');
    if (state.mapping?.uid) input.value = state.mapping.uid;

    const submit = el('button', 'primary');
    submit.type = 'submit';
    submit.textContent = state.mapping ? '更新并查看' : '保存并查看';

    form.append(input, submit);
    wrap.appendChild(form);

    const error = el('p', 'setup-err');
    error.hidden = true;
    wrap.appendChild(error);

    const tip = el(
      'div',
      'setup-tip',
      '打开 B 站个人主页，地址形如 space.bilibili.com/546195，末尾的数字就是 UID。关联关系只保存在本机浏览器。'
    );
    wrap.appendChild(tip);

    const link = el('a', 'setup-link', '去 B 站找这位博主 ↗');
    link.href = 'https://www.bilibili.com';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    wrap.appendChild(link);

    if (state.mapping) {
      const back = el('button', 'ghost js-back');
      back.type = 'button';
      back.textContent = '返回动态列表';
      wrap.appendChild(back);
    }

    if (state.mapping) {
      const unlink = el('button', 'ghost js-unlink');
      unlink.type = 'button';
      unlink.textContent = '解除关联';
      unlink.style.display = 'block';
      unlink.style.margin = '10px auto 0';
      wrap.appendChild(unlink);
    }

    ui.body.replaceChildren(wrap);
    ui.body.scrollTop = 0;
    setTimeout(() => {
      if (input.isConnected) input.focus({ preventScroll: true });
    }, 60);
  }

  function renderState({ kind, title, message, showRetry = false, showEdit = false }) {
    setHeaderMode('feed');
    if (state.mapping) updateCreator();
    else ui.creator.hidden = true;
    setRefreshBusy(false);

    const wrap = el('div', 'state');
    const art = el('div', 'state-art');
    art.innerHTML = kind === 'error' ? ICON.error : ICON.empty;
    wrap.appendChild(art);
    wrap.appendChild(el('h3', '', title));
    wrap.appendChild(el('p', '', message));

    const actions = el('div', 'state-actions');
    if (showRetry) {
      const retry = el('button', 'primary js-retry');
      retry.type = 'button';
      retry.textContent = '重新加载';
      actions.appendChild(retry);
    }
    if (showEdit) {
      const edit = el('button', 'ghost js-edit');
      edit.type = 'button';
      edit.textContent = state.mapping ? '更换 UID' : '关联 B 站账号';
      actions.appendChild(edit);
    }
    if (kind === 'error' && state.mapping) {
      const open = el('a', 'ghost', '在 B 站打开');
      open.href = `https://space.bilibili.com/${state.mapping.uid}`;
      open.target = '_blank';
      open.rel = 'noopener noreferrer';
      open.style.display = 'inline-flex';
      open.style.alignItems = 'center';
      open.style.textDecoration = 'none';
      actions.appendChild(open);
    }
    if (actions.children.length) wrap.appendChild(actions);

    ui.body.replaceChildren(wrap);
    ui.body.scrollTop = 0;
  }

  function renderEmpty() {
    renderState({
      kind: 'empty',
      title: '暂时没有动态',
      message: '这个 B 站账号可能还没有公开动态，也可能刚好被 B 站风控拦下了。稍等几秒再点“重新加载”试试。',
      showRetry: true,
      showEdit: true
    });
  }

  function renderError(error) {
    const detail = error?.message && error.message !== friendlyMessage(error) ? `\n${error.message}` : '';
    renderState({
      kind: 'error',
      title: '动态加载失败',
      message: friendlyMessage(error) + detail,
      showRetry: true,
      showEdit: true
    });
  }

  function createImages(images) {
    const grid = el('div', 'imgs');
    const list = images.slice(0, 9);
    grid.dataset.count = String(list.length);
    list.forEach((image, index) => {
      const img = document.createElement('img');
      img.className = 'card-img';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';
      img.src = image.url;
      img.alt = `动态图片 ${index + 1}`;
      img.dataset.full = image.url;
      img.addEventListener('error', () => {
        img.remove();
        if (!grid.querySelector('img')) grid.remove();
      });
      grid.appendChild(img);
    });
    return grid;
  }

  function createVideo(video, { live = false } = {}) {
    const card = document.createElement('a');
    card.className = 'video';
    card.href = video.url || '#';
    card.target = '_blank';
    card.rel = 'noopener noreferrer';

    const cover = el('div', 'video-cover');
    if (video.cover) {
      const img = document.createElement('img');
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';
      img.src = video.cover;
      img.alt = '';
      cover.appendChild(img);
    }

    if (live) {
      const badge = el('span', 'live-badge', video.status || '直播');
      cover.appendChild(badge);
    } else {
      const play = el('div', 'play');
      const circle = el('span');
      circle.innerHTML = ICON.play;
      play.appendChild(circle);
      cover.appendChild(play);
      if (video.duration) cover.appendChild(el('span', 'duration', video.duration));
    }

    const info = el('div', 'video-info');
    info.appendChild(el('div', 'video-title', video.title || (live ? 'B 站直播' : 'B 站视频')));
    const meta = el('div', 'video-meta');
    if (live) {
      meta.appendChild(el('span', '', video.status || '直播中'));
    } else {
      if (video.play) meta.appendChild(el('span', '', `${video.play} 播放`));
      if (video.danmaku) meta.appendChild(el('span', '', `${video.danmaku} 弹幕`));
    }
    if (meta.children.length) info.appendChild(meta);

    card.append(cover, info);
    return card;
  }

  function createArticle(article) {
    const wrap = el('div');
    if (article.cover) {
      const img = document.createElement('img');
      img.className = 'article-cover';
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';
      img.src = article.cover;
      img.alt = '';
      wrap.appendChild(img);
    }
    if (article.title) wrap.appendChild(el('div', 'card-title title-gap', article.title));
    if (article.desc) wrap.appendChild(el('div', 'text', article.desc));
    return wrap;
  }

  function createLinkCard(link) {
    const card = document.createElement('a');
    card.className = 'linkcard';
    card.href = link.url || '#';
    card.target = '_blank';
    card.rel = 'noopener noreferrer';
    if (link.cover) {
      const img = document.createElement('img');
      img.loading = 'lazy';
      img.referrerPolicy = 'no-referrer';
      img.src = link.cover;
      img.alt = '';
      card.appendChild(img);
    }
    const text = el('div', 'linkcard-text');
    text.appendChild(el('div', 'linkcard-title', link.title || '在 B 站查看'));
    text.appendChild(el('div', 'linkcard-desc', 'B 站内容 ↗'));
    card.appendChild(text);
    return card;
  }

  function createOrig(orig) {
    const box = el('div', 'orig');
    const name = orig.authorName ? `@${orig.authorName}` : 'B 站用户';
    box.appendChild(el('div', 'orig-head', `转发自 ${name}`));
    if (orig.text) box.appendChild(el('div', 'text', orig.text));
    if (orig.video) box.appendChild(createVideo(orig.video));
    else if (orig.images?.length) box.appendChild(createImages(orig.images));
    if (orig.live) box.appendChild(createVideo(orig.live, { live: true }));
    if (orig.link) box.appendChild(createLinkCard(orig.link));
    if (!orig.text && !orig.video && !orig.images?.length && !orig.live && !orig.link) {
      box.appendChild(el('div', 'text', '原动态内容不可见'));
    }
    return box;
  }

  function createCard(item) {
    const card = el('article', 'card');
    const meta = el('div', 'meta');
    meta.appendChild(el('span', 'tag', item.label));
    if (item.pubTime) meta.appendChild(el('span', 'time', item.pubTime));
    if (item.topic) meta.appendChild(el('span', 'topic', `#${item.topic}`));
    card.appendChild(meta);

    if (item.article) {
      card.appendChild(createArticle(item.article));
    } else if (item.text) {
      card.appendChild(el('div', 'text', item.text));
    }

    if (item.video) card.appendChild(createVideo(item.video));
    if (item.live) card.appendChild(createVideo(item.live, { live: true }));
    if (!item.video && item.images?.length) card.appendChild(createImages(item.images));
    if (item.link) card.appendChild(createLinkCard(item.link));

    if (item.orig) {
      card.appendChild(createOrig(item.orig));
    } else if (item.label === '转发') {
      card.appendChild(el('div', 'orig-empty', '原动态已删除或不可见'));
    }

    const stats = el('div', 'stats');
    const like = el('span', 'stat');
    like.appendChild(svgSpan(ICON.like));
    like.appendChild(document.createTextNode(formatCount(item.stats.like)));
    const comment = el('span', 'stat');
    comment.appendChild(svgSpan(ICON.comment));
    comment.appendChild(document.createTextNode(formatCount(item.stats.comment)));
    const forward = el('span', 'stat');
    forward.appendChild(svgSpan(ICON.forward));
    forward.appendChild(document.createTextNode(formatCount(item.stats.forward)));
    stats.append(like, comment, forward);

    if (item.url) {
      const link = el('a', 'open-link', '查看原动态 ↗');
      link.href = item.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      stats.appendChild(link);
    }
    card.appendChild(stats);
    return card;
  }

  function renderList({ preserveScroll = false } = {}) {
    if (!state.items.length) {
      renderEmpty();
      return;
    }

    setHeaderMode('feed');
    updateCreator();
    setRefreshBusy(false);

    const scrollTop = ui.body.scrollTop;
    const fragment = document.createDocumentFragment();
    state.items.forEach((item) => fragment.appendChild(createCard(item)));

    if (state.hasMore) {
      const more = el('button', 'more js-more', '加载更多');
      more.type = 'button';
      fragment.appendChild(more);
    } else {
      fragment.appendChild(el('div', 'end', '已经到底啦 · B站动态'));
    }

    ui.body.replaceChildren(fragment);
    if (preserveScroll) ui.body.scrollTop = scrollTop;
    else ui.body.scrollTop = 0;
  }

  function appendInlineError(message) {
    const box = el('div', 'inline-error', message);
    ui.body.appendChild(box);
    const retry = el('button', 'more js-more', '重试加载更多');
    retry.type = 'button';
    retry.style.marginTop = '10px';
    ui.body.appendChild(retry);
  }

  async function loadFeed({ force = false, more = false } = {}) {
    if (!state.mapping) {
      renderSetup();
      return;
    }
    if (state.loading || state.loadingMore) return;

    const seq = ++state.reqSeq;
    const secUid = state.secUid;
    const uid = state.mapping.uid;

    if (more) {
      state.loadingMore = true;
      const button = ui.body.querySelector('.js-more');
      if (button) {
        button.disabled = true;
        button.textContent = '加载中…';
      }
    } else {
      state.loading = true;
      renderSkeleton();
    }

    try {
      const data = await requestFeed(uid, more ? state.offset : '', force);
      if (seq !== state.reqSeq || state.secUid !== secUid) return;

      if (more) {
        const seen = new Set(state.items.map((item) => item.id));
        const extra = data.items.filter((item) => !seen.has(item.id));
        state.items = state.items.concat(extra);
      } else {
        state.items = data.items;
      }
      state.offset = data.offset || '';
      state.hasMore = Boolean(data.hasMore);
      if (data.author) state.biliAuthor = data.author;
      state.loadedSecUid = secUid;

      if (!state.items.length) {
        renderEmpty();
      } else {
        renderList({ preserveScroll: more });
      }
    } catch (error) {
      if (seq !== state.reqSeq || state.secUid !== secUid) return;
      if (more) {
        renderList({ preserveScroll: true });
        appendInlineError(friendlyMessage(error));
      } else {
        renderError(error);
      }
    } finally {
      if (seq === state.reqSeq) {
        state.loading = false;
        state.loadingMore = false;
        setRefreshBusy(false);
      }
    }
  }

  function loadMore() {
    if (!state.mapping || !state.hasMore || state.loading || state.loadingMore) return;
    loadFeed({ more: true });
  }

  async function handleSetupSubmit(form) {
    const input = form.querySelector('.uid-input');
    const submit = form.querySelector('.primary');
    const errorEl = ui.body.querySelector('.setup-err');
    if (!input || !submit || !errorEl) return;

    const uid = input.value.trim();
    if (!/^\d{1,12}$/.test(uid)) {
      errorEl.textContent = friendlyMessage(feedError('BAD_UID'));
      errorEl.hidden = false;
      input.focus();
      return;
    }

    const originalText = submit.textContent;
    submit.disabled = true;
    input.disabled = true;
    submit.textContent = '加载中…';
    errorEl.hidden = true;

    try {
      const data = await requestFeed(uid, '', true);
      await saveMapping(state.secUid, uid);

      state.mapping = { uid };
      state.biliAuthor = data.author || null;
      state.items = data.items;
      state.offset = data.offset || '';
      state.hasMore = Boolean(data.hasMore);
      state.loadedSecUid = state.secUid;
      updateInjectedButtonState();

      if (!state.items.length) renderEmpty();
      else renderList();
    } catch (error) {
      errorEl.textContent = friendlyMessage(error) + (error.message && error.message !== friendlyMessage(error) ? `\n${error.message}` : '');
      errorEl.hidden = false;
    } finally {
      submit.disabled = false;
      input.disabled = false;
      submit.textContent = originalText;
    }
  }

  async function unlinkAccount() {
    if (!state.secUid) return;
    await deleteMapping(state.secUid);
    state.mapping = null;
    state.biliAuthor = null;
    state.items = [];
    state.offset = '';
    state.hasMore = false;
    state.loadedSecUid = null;
    updateInjectedButtonState();
    renderSetup();
  }

  // -------------------------------------------------------------------------
  // 生命周期
  // -------------------------------------------------------------------------

  function injectStylesForPage() {
    // 页面级样式只用于给浮层按钮的 hover 提供兜底，按钮关键样式均为内联
    if (document.getElementById('dy-bili-inline-style')) return;
    const style = document.createElement('style');
    style.id = 'dy-bili-inline-style';
    style.textContent = '#dy-bili-open-btn:hover{background:rgba(255,255,255,.48)!important;}';
    (document.head || document.documentElement).appendChild(style);
  }

  function init() {
    if (!getProfile()) return;

    const profile = getProfile();
    state.secUid = profile.secUid;
    state.nickname = profile.nickname;
    state.profileSince = Date.now();

    injectStylesForPage();
    tryInject();
    scheduleFallback();

    loadMapping(profile.secUid).then((mapping) => {
      if (state.secUid !== profile.secUid) return;
      state.mapping = mapping;
      updateInjectedButtonState();
    });

    let injectTimer = null;
    const scheduleInject = () => {
      if (injectTimer) return;
      injectTimer = setTimeout(() => {
        injectTimer = null;
        if (getProfile()) tryInject();
      }, 200);
    };

    const observer = new MutationObserver(scheduleInject);
    observer.observe(document.documentElement, { childList: true, subtree: true });

    setInterval(() => {
      if (location.href !== lastHref) handleRouteChange();
      if (getProfile()) tryInject();
    }, 800);
  }

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !ui) return;
    if (!ui.lightbox.hidden) {
      event.stopPropagation();
      closeLightbox();
      return;
    }
    if (ui.drawer.classList.contains('open')) {
      event.stopPropagation();
      closePanel();
    }
  }, true);

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes[MAP_KEY] || !state.secUid) return;
    const nextMap = changes[MAP_KEY].newValue || {};
    const next = nextMap[state.secUid]?.uid ? { uid: String(nextMap[state.secUid].uid) } : null;
    state.mapping = next;
    updateInjectedButtonState();
  });

  init();
})();
