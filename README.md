# 跨平台助手

一个 Chrome / Edge Manifest V3 扩展：打开抖音博主主页时，右下角会出现红色的「Bilibili」浮动入口，点开后从右侧滑出抖音深色风格的抽屉，查看**手动关联**的 B 站账号动态。

![面板预览](docs/panel-preview.png)

> **0.2.0 起界面层用 Vue 3 + Vite 重写**（原先是一份 1200 行的原生 JS 内容脚本）。扩展的运行形态没有变化：`content script` 渲染 Shadow DOM 抽屉，`service worker` 负责跨域请求与签名。

## 功能

- 打开抖音 `https://www.douyin.com/user/...` 主页时，右下角自动显示红色「Bilibili」浮动入口；入口独立于抖音页面结构，抖音改版也不影响显示。
- 首次点击输入 B 站 UID，按该抖音博主的 `sec_uid` 记住；支持更换 UID、解除关联。
- 展示图文、视频投稿、转发、专栏、直播等动态；图片支持灯箱查看；支持加载更多。
- 请求失败自动重试；动态结果本地缓存 90 秒，可手动刷新。
- Shadow DOM 隔离样式，深色底 + 抖音红 `#FE2C55`，不污染抖音页面。
- **不自动猜测跨平台博主**，抖音博主 ↔ B 站账号完全由用户手动关联。

## 技术栈

| 层 | 实现 |
| --- | --- |
| 内容脚本 UI | Vue 3（`<script setup>` 单文件组件），Vite 打包成自包含 IIFE |
| 样式隔离 | 一份 CSS 通过 `?inline` 打包成字符串，注入 Shadow DOM |
| 后台 | MV3 service worker，ES 模块按职责拆分（签名 / cookie / 抓取 / 归一化） |
| 构建 | Vite `lib` 模式，产出无 ESM 的 `content.js` + `background.js` |
| 测试 | Node 内置 `node:test`，无需额外测试框架 |

## 快速开始

```bash
npm install
npm run build
```

1. 打开 `chrome://extensions`（Edge 为 `edge://extensions`）。
2. 右上角开启「开发者模式」。
3. 点击「加载已解压的扩展程序」，选择本项目的 **`dist/`** 目录（不是 `src/`）。
4. 打开任意抖音博主主页，右下角会出现红色的「Bilibili」浮动入口。

> Chrome 137 起，官方版 Chrome 不再支持通过 `--load-extension` 命令行加载扩展；手动加载不受影响。自动化测试建议使用 Edge 或 Chrome for Testing。
>
> 改动源码后需要重新 `npm run build`（或在 `npm run dev` 监听下构建），再到扩展管理页点一次刷新；已打开的抖音页面也要刷新。

## 使用

1. 在 B 站找到该博主的个人空间，地址形如 `https://space.bilibili.com/546195`，末尾数字就是 **UID**。
2. 回到抖音博主主页，点右下角的「Bilibili」，输入 UID，点「保存并查看」。
3. 关联关系保存在本机 `chrome.storage.local`，下次打开同一位抖音博主可直接查看。
4. 面板右上角依次是：刷新、关联设置、关闭；`Esc` 可先关闭图片灯箱，再关闭面板。

浮动入口固定在页面右下角；面板打开时会暂时隐藏，关闭后重新出现。

## 开发

```bash
npm run dev       # 监听源码变化，重建 dist/
npm run preview   # 本地假抖音页面 + mock 数据，不访问抖音/B站
npm test          # 单元 + 后台集成测试
npm run verify    # 校验 dist/ 能否被浏览器直接加载
npm run zip       # 构建并打包成商店用的 ZIP
```

- 预览地址：`http://127.0.0.1:45999/user/testuser?linked=1`
  - `?linked=1` 模拟「已关联 B 站账号」
  - `&uid=1` 模拟风控错误，`&uid=2` 模拟空动态
  - 顶部按钮可模拟 SPA 切换博主 / 离开博主主页，用来验证宿主节点重建
- `npm run dev` 会同时监听 `manifest.json`、`rules.json`、`icons/` 并拷贝到 `dist/`，但扩展本身仍需在 `chrome://extensions` 手动刷新。

## 目录结构

```
cross-platform-assistant/
├── src/
│   ├── manifest.json          # MV3 配置
│   ├── rules.json             # DNR 请求头改写
│   ├── icons/                 # 16 / 48 / 128 PNG
│   ├── background/            # service worker
│   │   ├── index.js           # bili:feed 消息入口
│   │   ├── feed.js            # 缓存、重试、指纹轮换
│   │   ├── bili-api.js        # 请求、WBI key、错误映射
│   │   ├── wbi.js / md5.js    # WBI 签名
│   │   ├── cookies.js         # buvid3 / buvid4 / b_nut
│   │   ├── normalize.js       # 接口数据 → 面板数据
│   │   └── cache.js / session.js / request.js
│   └── content/               # Vue 3 内容脚本
│       ├── index.js           # Shadow DOM 挂载 + SPA 路由跟随
│       ├── App.vue
│       ├── components/        # 入口按钮、抽屉、动态卡片、灯箱、空/错态
│       ├── composables/usePanel.js   # 唯一状态源
│       ├── lib/               # 消息、storage、博主识别、格式化、图标
│       └── styles/panel.css
├── scripts/
│   ├── build.mjs              # 构建（content / background / 静态资源）
│   ├── verify.mjs             # 产物自检
│   ├── preview.mjs            # 本地预览服务器 + chrome.* mock
│   ├── package.ps1            # 打包 ZIP
│   └── preview/fixtures.mjs   # 演示数据
├── tests/                     # node:test
├── dist/                      # 构建产物（加载这个目录）
└── docs/                      # 预览图、隐私政策
```

## 实现要点

- **内容脚本**：入口与抽屉都挂在 `document.documentElement` 下的一个 Shadow DOM 容器里，Vue 只渲染容器内部；样式随 `<style>` 注入 shadow root，抖音的 CSS 与扩展互不影响。
- **事件隔离**：抽屉是非模态浮层，容器上对 `click / wheel / touch / key*` 等事件 `stopPropagation`，点击与滚动不会穿透到抖音（实测抖音页面收到的点击数为 0）。
- **状态管理**：`composables/usePanel.js` 用一份 `reactive` state 描述 `idle / setup / loading / list / empty / error`，组件只负责渲染；请求带自增序号，切换博主或关闭面板后旧响应直接丢弃。
- **SPA 跟随**：800ms 定时器兜底路由变化，`MutationObserver` 兜底宿主节点被抖音重渲染删除；从抖音首页点进博主主页也会出现入口（旧版需要刷新页面）。
- **后台**：拆分模块但逻辑未变——WBI 签名（含 MD5）、`buvid3 + buvid4` 成对指纹、90 秒 session 缓存、风控换指纹重试一次。
- **构建**：MV3 的 `content_scripts` 不支持 ESM，所以两个入口都打包成 IIFE；`process.env.NODE_ENV` 在 Vite lib 模式下不会被自动替换，构建脚本里显式定义了它，否则扩展里会引用不存在的 `process`。

## 与原生 JS 版本的差异

| 项目 | 0.1.1（原生 JS） | 0.2.0（Vue 3） |
| --- | --- | --- |
| UI 构建 | `document.createElement` + `innerHTML` 拼装 | Vue 单文件组件 |
| 状态 | 闭包变量 + 手动调用 `renderXxx()` | `reactive` store + 模板渲染 |
| 事件 | 全局事件委托 + `data-*` 选择器 | 组件事件 / `v-model` |
| 样式 | 一大段 CSS 字符串常量 | `panel.css`，构建时内联 |
| 构建 | 零构建，直接加载 `extension/` | Vite 构建，加载 `dist/` |

顺带修掉的几个小问题：

- 专栏卡片不再把封面重复渲染成一张图片网格。
- 「加载更多」失败时不再同时出现两个重试按钮。
- 面板关闭时给抽屉加 `inert`，焦点不会残留在已隐藏的抽屉里（Chrome 不再报 aria-hidden 警告）。
- 动态图片补了 `width` / `height`，图片懒加载不引起布局抖动。

## 权限说明

| 权限 | 用途 |
| --- | --- |
| `storage` | 保存抖音博主 → B站 UID 映射、短期动态缓存 |
| `cookies` | 写入 B 站设备指纹 cookie（buvid3 / buvid4），不读取、不修改登录凭证 |
| `declarativeNetRequestWithHostAccess` | 为 B 站 API 请求补 `Referer` / `Origin`，通过接口校验 |
| `host_permissions` | 仅限 `www.douyin.com`、`api.bilibili.com`、`www.bilibili.com` |

扩展不会把数据发送到 B 站和抖音以外的任何服务器，也不包含统计/上报代码。

## 已知限制 / 常见问题

- **B站风控**：B 站接口有概率返回 `-352` 或空列表，扩展会重试。仍失败时，建议先在浏览器打开并登录 B 站、随便浏览一下，再点面板里的「重新加载」。登录后成功率更高、可见内容更全。
- **未登录 B 站**：也能使用；动态内容以 B 站公开数据为准。
- **抖音改版**：入口是独立的右下角浮动按钮，不依赖抖音页面的 DOM 结构，正常不会受改版影响；如果哪天入口没有出现，刷新页面即可。
- **广告拦截 / 隐私扩展**：可能拦截 B 站请求或 cookie，必要时为 `bilibili.com` 放行。
- 抖音页面偶尔会因自身原因白屏（非扩展导致），此时仍可通过右下角浮动入口打开面板。

## 已验证

- `npm test`：19 项测试全部通过
  - MD5 与标准向量 / `node:crypto` 对比
  - WBI 签名（排序、`wts`、`w_rid`、字符过滤、回归向量）
  - 接口数据归一化（视频、图文、转发、直播、专栏、链接卡片、空数据）
  - 后台消息链路集成：`bili:feed` → 签名 → 指纹 cookie → 抓取 → 归一化 → 90 秒缓存 / `force` / 风控重试
- `npm run verify`：`dist/` 自检通过（manifest 引用齐全、图标尺寸正确、两个入口都是经典脚本且不含 `eval`）
- 浏览器内（mock `chrome.*`）验证：
  - 浮动入口显隐、抽屉打开/关闭、12 → 24 条加载更多且滚动位置保持
  - 图片灯箱、`Esc` 先关灯箱再关面板
  - 刷新时的骨架屏与旋转图标、空态、错误态与三个操作按钮
  - 首次关联（含非法 UID、账号不存在、风控报错）、更换 UID、返回列表、解除关联
  - SPA 切换博主 / 离开主页 / 返回后的宿主重建与状态重置
  - 面板内点击不穿透到页面
- 尚未在真实抖音 + B 站环境复测（需要人工登录与线上风控），升级后建议按「使用」章节自测一遍。

## 免责声明

本项目仅供个人学习与自用，请遵守抖音与哔哩哔哩的服务条款。第三方页面结构或接口变化可能导致功能失效。
