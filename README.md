# 跨平台助手

一个 Chrome / Edge Manifest V3 扩展：打开抖音博主主页时，右下角会出现红色的「Bilibili」浮动入口，点开后从右侧滑出抖音深色风格的抽屉，查看**手动关联**的 B 站账号动态；同时在面板顶部维护这位创作者在小红书、微博、快手、知乎的主页链接。在抖音 / B 站视频页还会出现「弹幕发送者」入口，用来查看每条弹幕的发送者。

![面板预览](docs/panel-preview.png)

> **0.2.0 起界面层用 Vue 3 + Vite 重写**（原先是一份 1200 行的原生 JS 内容脚本），运行形态不变：`content script` 渲染 Shadow DOM 抽屉，`service worker` 负责跨域请求与签名。
>
> **0.3.0 起加入多平台主页关联**：平台抽成注册表，存储升级为多平台结构（旧数据自动迁移），并新增工具栏弹窗管理页。
>
> **0.4.0 起支持查看弹幕发送者**：B 站视频页解析弹幕 protobuf 并反查 midHash（1–10 位用彩虹表、16 位用区间 MITM），抖音视频页旁路读取页面弹幕接口响应；鼠标悬停在视频弹幕上会浮出「查看发送者」或「查看候选」按钮。

## 功能

- 打开抖音 `https://www.douyin.com/user/...` 主页时，右下角自动显示红色「Bilibili」浮动入口；入口独立于抖音页面结构，抖音改版也不影响显示。
- 首次点击输入 B 站 UID，按该抖音博主的 `sec_uid` 记住；支持更换 UID、解除关联。
- **多平台名片**：面板顶部列出抖音（当前页）和已关联的 B 站 / 小红书 / 微博 / 快手 / 知乎主页，点一下即可跳转。
- **「+ 关联」编辑页**：每个平台都可以填账号 ID，或直接粘贴主页链接；B 站 UID 是动态来源，必填。
- **工具栏管理页**：点击扩展图标打开弹窗，查看、搜索、编辑、删除全部关联，并支持 JSON 导入 / 导出。
- 旧版只存了 B 站 UID 的数据会自动迁移到新结构，无需重新关联。
- 展示图文、视频投稿、转发、专栏、直播等动态；图片支持灯箱查看；支持加载更多。
- 请求失败自动重试；动态结果本地缓存 90 秒，可手动刷新。
- Shadow DOM 隔离样式，深色底 + 抖音红 `#FE2C55`，不污染抖音页面。
- **不自动猜测跨平台博主**，抖音博主与各平台账号完全由用户手动关联。
- **弹幕发送者（B 站视频页）** · 读取当前分 P 的弹幕。点击「查看候选」可查看与弹幕标识匹配的账号。
- **弹幕发送者（抖音视频页）**：右下角「弹幕发送者」入口，旁路读取抖音页面已加载的弹幕响应；悬停视频里的弹幕 / 面板里的弹幕会显示「查看发送者」，点击后通过页面接口把数字用户 ID 换成 sec_uid，新标签页打开抖音主页。

## 技术栈

| 层 | 实现 |
| --- | --- |
| 内容脚本 UI | Vue 3（`<script setup>` 单文件组件），Vite 打包成自包含 IIFE |
| 样式隔离 | 一份 CSS 通过 `?inline` 打包成字符串，注入 Shadow DOM |
| 后台 | MV3 service worker，ES 模块按职责拆分（签名 / cookie / 抓取 / 归一化） |
| 构建 | Vite `lib` 模式，产出无 ESM 的 `content.js` + `background.js` + `popup.js` |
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
5. 点击浏览器工具栏的扩展图标，可以打开关联管理页（弹窗）。

> Chrome 137 起，官方版 Chrome 不再支持通过 `--load-extension` 命令行加载扩展；手动加载不受影响。自动化测试建议使用 Edge 或 Chrome for Testing。
>
> 改动源码后需要重新 `npm run build`（或在 `npm run dev` 监听下构建），再到扩展管理页点一次刷新；已打开的抖音页面也要刷新。

## 使用

1. 在 B 站找到该博主的个人空间，地址形如 `https://space.bilibili.com/546195`，末尾数字就是 **UID**。
2. 回到抖音博主主页，点右下角的「Bilibili」，输入 UID，点「保存并查看」。
3. 保存后，面板顶部会显示平台名片。点「+ 关联」可继续补充小红书、微博、快手、知乎的主页：填账号 ID 或直接粘贴主页链接都行，留空即删除该平台。
4. 关联关系保存在本机 `chrome.storage.local`，下次打开同一位抖音博主可直接查看。
5. 面板右上角依次是：刷新、平台关联、关闭；`Esc` 可先关闭图片灯箱，再关闭面板。
6. 点扩展图标打开管理页，可以搜索、编辑、删除关联，也可以导出 JSON 备份或换机器时导入。
7. 在 B 站视频页悬停弹幕。播放器提供有效 UID 时可查看主页。仅有哈希时点「查看候选」，即使只查到一个账号也无法确认身份。面板按弹幕标识分组，同组可能包含不同用户。
8. 打开抖音视频页（`https://www.douyin.com/video/...` 或主页视频弹窗），悬停视频里的弹幕或面板里的弹幕，点击「查看发送者」即可打开发送者主页。抖音弹幕由页面按播放时间段请求，播放或拖动视频后会陆续出现在面板里。

浮动入口固定在页面右下角；面板打开时会暂时隐藏，关闭后重新出现。其他平台目前只保存主页链接，不抓取内容——这样既不触发各平台风控，也不需要额外的接口签名。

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
  - `&multi=1` 额外预置小红书 / 微博链接，用来预览多平台名片
  - `&uid=1` 模拟风控错误，`&uid=2` 模拟空动态
  - 顶部按钮可模拟 SPA 切换博主 / 离开博主主页，用来验证宿主节点重建
- 管理页预览：`http://127.0.0.1:45999/popup`（同一个 mock 存储，可直接试搜索 / 编辑 / 删除）
- 弹幕预览（抖音）：`http://127.0.0.1:45999/video/123456789`（mock 弹幕接口 + 主世界 hook 捕获）
- 弹幕预览（B站）：`http://127.0.0.1:45999/video/BV1xx411c7mD`（mock 弹幕数据）
- `npm run dev` 会同时监听 `manifest.json`、`rules.json`、`popup/popup.html`、`icons/` 并拷贝到 `dist/`，但扩展本身仍需在 `chrome://extensions` 手动刷新。

## 目录结构

```
cross-platform-assistant/
├── src/
│   ├── manifest.json          # MV3 配置
│   ├── rules.json             # DNR 请求头改写
│   ├── icons/                 # 16 / 48 / 128 PNG
│   ├── shared/                # 内容脚本与弹窗共用
│   │   ├── platforms.js       # 平台注册表（名称 / 颜色 / ID 解析 / 跳转链接）
│   │   ├── links.js           # 多平台关联存储、旧数据迁移、导入导出
│   │   └── danmaku.js         # 弹幕视频地址解析、抖音弹幕归一化
│   ├── popup/                 # 工具栏弹窗：关联管理页
│   │   ├── popup.html
│   │   ├── main.js
│   │   ├── Popup.vue
│   │   ├── EditorForm.vue
│   │   └── popup.css
│   ├── background/            # service worker
│   │   ├── index.js           # bili:feed 消息入口
│   │   ├── feed.js            # 缓存、重试、指纹轮换
│   │   ├── bili-api.js        # 请求、WBI key、错误映射
│   │   ├── danmaku.js         # B 站弹幕分段抓取、发送者反查 / 缓存
│   │   ├── danmaku-proto.js   # 弹幕 protobuf 解码
│   │   ├── bili-crc.js        # CRC32 / CRC 拼接
│   │   ├── bili-mid.js        # 1–10 位 UID 彩虹表反查
│   │   ├── bili-mid16.js      # 16 位 UID 区间 MITM 反查
│   │   ├── wbi.js / md5.js    # WBI 签名
│   │   ├── cookies.js         # buvid3 / buvid4 / b_nut
│   │   ├── normalize.js       # 接口数据 → 面板数据
│   │   └── cache.js / session.js / request.js
│   ├── content/               # Vue 3 内容脚本（动态面板）
│       ├── index.js           # Shadow DOM 挂载 + SPA 路由跟随
│       ├── App.vue
│       ├── components/        # 入口、抽屉、平台名片、关联编辑、动态卡片、灯箱
│       ├── composables/usePanel.js   # 唯一状态源
│       ├── lib/               # 消息、博主识别、格式化、图标
│       └── styles/panel.css
│   └── danmaku/               # 弹幕发送者内容脚本
│   │   ├── index.js           # Shadow DOM 挂载 + SPA 跟随
│   │   ├── App.vue            # 弹幕列表 / 发送者筛选 / 名片
│   │   ├── hook.js            # 主世界 hook：旁路读取抖音弹幕响应
│   │   ├── composables/useDanmaku.js
│   │   ├── lib/messaging.js
│   │   └── styles.css
├── scripts/
│   ├── build.mjs              # 构建（content / background / popup / danmaku / 静态资源）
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
- **状态管理**：`composables/usePanel.js` 用一份 `reactive` state 描述 `idle / setup / links / loading / list / empty / error`，组件只负责渲染；请求带自增序号，切换博主或关闭面板后旧响应直接丢弃。
- **SPA 跟随**：800ms 定时器兜底路由变化，`MutationObserver` 兜底宿主节点被抖音重渲染删除；从抖音首页点进博主主页也会出现入口（旧版需要刷新页面）。
- **平台抽象**：`shared/platforms.js` 声明平台名称、颜色、ID 解析和主页 URL。新增平台只要加一项，面板名片、关联编辑页、弹窗管理页会同时出现；其他平台只做链接级关联，不抓内容。
- **弹幕发送者（B 站）**：后台先用 `x/web-interface/view` 取 `cid`（按 `?p=` 选择分 P），再用 WBI 签名请求 `x/v2/dm/wbi/web/seg.so`，用内置的最小 protobuf 解码器解析 `DanmakuElem`。发送者延迟到点击「查看发送者」或「查看候选」时再反查：1–10 位用彩虹表（6–10 位拆成 5 位前缀 + 5 位后缀），16 位按 B 站 UID 区间规律 `UID = 3461562035603456 + k·2^21 + j (0≤j<1000)` 做「高 9 位 + 低 7 位」MITM，先用已知/学到的 5 位号段快速扫描，找不到再扫描完整区间；候选再通过 `x/web-interface/card` 确认账号存在并取昵称头像，结果缓存在 `chrome.storage.local`。
- **弹幕发送者（抖音）**：抖音弹幕接口带动态签名，扩展不逆签名，而是在 MAIN world 以 `document_start` 注入 `hook.js`，旁路克隆页面自身的 `/aweme/v1/web/danmaku/` 响应，通过 `postMessage` 交给隔离世界的内容脚本；hook 会缓存已捕获响应，并在点击「查看发送者」时用页面自身的登录态请求 `/aweme/v1/web/user/profile/other/?user_id=...` 换取 `sec_uid`，再打开 `douyin.com/user/{sec_uid}`。
- **视频弹幕悬停** · B 站使用播放器提供的 UID 或查询哈希候选。抖音优先匹配弹幕 ID，缺少 ID 时匹配过去 15 秒内的同文记录。涉及不同用户时停止跳转。文本匹配仍可能受弹幕缺失、延迟或视频切换影响。
- **存储升级**：`shared/links.js` 把 `dyBiliMap` 从 `secUid → { uid }` 升级为 `secUid → { nickname, platforms }`。读取时归一化 v1 数据（惰性迁移，不阻塞首屏），写入时落盘 v2；导入导出也走同一层校验，非法 ID 会被丢弃。
- **弹窗**：`popup/` 是一个独立的 IIFE 入口，和内容脚本共享 `shared/` 的注册表与存储层，但不依赖 service worker，打开即可管理。
- **后台**：拆分模块但逻辑未变——WBI 签名（含 MD5）、`buvid3 + buvid4` 成对指纹、90 秒 session 缓存、风控换指纹重试一次。
- **构建**：MV3 的 `content_scripts` 不支持 ESM，所以三个入口都打包成 IIFE；`process.env.NODE_ENV` 在 Vite lib 模式下不会被自动替换，构建脚本里显式定义了它，否则扩展里会引用不存在的 `process`。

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
| `storage` | 保存抖音博主 → 多平台主页关联、短期动态缓存 |
| `cookies` | 写入 B 站设备指纹 cookie（buvid3 / buvid4），不读取、不修改登录凭证 |
| `declarativeNetRequestWithHostAccess` | 为 B 站 API 请求补 `Referer` / `Origin`，通过接口校验 |
| `host_permissions` | 仅限 `www.douyin.com`、`api.bilibili.com`、`www.bilibili.com` |

扩展不会把数据发送到 B 站和抖音以外的任何服务器，也不包含统计/上报代码。

## 已知限制 / 常见问题

- **B站风控**：B 站接口有概率返回 `-352` 或空列表，扩展会重试。仍失败时，建议先在浏览器打开并登录 B 站、随便浏览一下，再点面板里的「重新加载」。登录后成功率更高、可见内容更全。
- **其他平台只到链接级**：小红书、微博、快手、知乎目前只保存主页链接，不抓取内容；各平台签名与风控差异较大，链接级也避免触碰服务条款。
- **B 站新账号的弹幕发送者**：B 站只下发 `midHash`，CRC32 本身存在碰撞。扩展列出已找到的候选账号，优先 16 位候选，再按 UID 位数从短到长；首次反查 16 位 UID 需要构建约 64 MB 的 7 位后缀表（约 0.5 秒），之后会缓存结果。极少数历史 11–15 位 UID 仍可能无法反查。
- **抖音弹幕时机**：抖音面板展示的是页面已经请求到的弹幕；如果刚打开面板还没数据，播放视频、拖动进度条或打开抖音弹幕列表即可触发请求并自动填充。
- **弹幕只支持视频页**：B 站支持普通视频播放页（`/video/BV...`、`/video/av...`，含分 P），暂不支持番剧 / 直播；抖音支持 `/video/...`、`/note/...` 和主页视频弹窗（`?modal_id=`）。
- **未登录 B 站**：也能使用；动态内容以 B 站公开数据为准。
- **抖音改版**：入口是独立的右下角浮动按钮，不依赖抖音页面的 DOM 结构，正常不会受改版影响；如果哪天入口没有出现，刷新页面即可。
- **广告拦截 / 隐私扩展**：可能拦截 B 站请求或 cookie，必要时为 `bilibili.com` 放行。
- 抖音页面偶尔会因自身原因白屏（非扩展导致），此时仍可通过右下角浮动入口打开面板。

## 已验证

- `npm test`：53 项测试全部通过
  - MD5 与标准向量 / `node:crypto` 对比
  - WBI 签名（排序、`wts`、`w_rid`、字符过滤、回归向量）
  - 接口数据归一化（视频、图文、转发、直播、专栏、链接卡片、空数据）
  - 后台消息链路集成：`bili:feed` → 签名 → 指纹 cookie → 抓取 → 归一化 → 90 秒缓存 / `force` / 风控重试
  - 平台注册表：各平台主页链接 / 纯 ID 解析、跳转 URL 生成
  - 关联存储：v1 → v2 迁移、多平台增删、非法 ID 过滤、导入导出与损坏条目跳过
  - 弹幕：抖音 / B 站视频地址解析、抖音弹幕归一化、弹幕 protobuf 解码、1–10 位彩虹表反查、16 位区间反查
  - 弹幕后台链路：`bili:danmaku` → view 接口 → WBI 签名 → 分段 protobuf 解码；`bili:resolve-sender` → 名片验证 / 本地缓存 / 16 位反查；`cpa:open-tab` URL 校验
- `npm run verify`：`dist/` 自检通过（manifest 引用齐全、图标尺寸正确、content / danmaku / danmaku-hook / background / popup 入口都是经典脚本且不含 `eval`）
- 浏览器内（mock `chrome.*`）验证：
  - 浮动入口显隐、抽屉打开/关闭、12 → 24 条加载更多且滚动位置保持
  - 图片灯箱、`Esc` 先关灯箱再关面板
  - 刷新时的骨架屏与旋转图标、空态、错误态与三个操作按钮
  - 首次关联（含非法 UID、账号不存在、风控报错）、更换 UID、返回列表、解除关联
  - 多平台名片显示与跳转、关联编辑页的校验 / 保存 / 清空平台、旧数据迁移后的展示
  - 管理页：列表、搜索（昵称 / sec_uid / 平台名）、编辑、添加、二次确认删除
  - SPA 切换博主 / 离开主页 / 返回后的宿主重建与状态重置
  - 面板内点击不穿透到页面
- 尚未在真实抖音 + B 站环境复测（需要人工登录与线上风控），升级后建议按「使用」章节自测一遍。

## 免责声明

本项目仅供个人学习与自用，请遵守抖音与哔哩哔哩的服务条款。第三方页面结构或接口变化可能导致功能失效。
