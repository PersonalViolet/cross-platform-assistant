# 跨平台助手

一个 Chrome / Edge Manifest V3 扩展：在抖音博主主页注入「B站动态」按钮，点开后从右侧滑出抖音深色风格的抽屉，查看**手动关联**的 B 站账号动态。

![面板预览](docs/panel-preview.png)

## 功能

- 在抖音 `https://www.douyin.com/user/...` 主页自动注入「B站动态」按钮，优先放在「私信 / 关注」旁边，尺寸与抖音按钮一致。
- 首次点击输入 B 站 UID，按该抖音博主的 `sec_uid` 记住；支持更换 UID、解除关联。
- 展示图文、视频投稿、转发、专栏、直播等动态；图片支持灯箱查看；支持加载更多。
- 请求失败自动重试；动态结果本地缓存 90 秒，可手动刷新。
- Shadow DOM 隔离样式，深色底 + 抖音红 `#FE2C55`，不污染抖音页面。
- **不自动猜测跨平台博主**，抖音博主 ↔ B 站账号完全由用户手动关联。

## 安装

1. 打开 `chrome://extensions`（Edge 为 `edge://extensions`）。
2. 右上角开启「开发者模式」。
3. 点击「加载已解压的扩展程序」，选择本项目的 `extension/` 目录。
4. 打开任意抖音博主主页，页面头部的「私信 / 关注」旁会出现「bilibili」按钮。

> Chrome 137 起，官方版 Chrome 不再支持通过 `--load-extension` 命令行加载扩展；手动加载不受影响。自动化测试建议使用 Edge 或 Chrome for Testing。

## 使用

1. 在 B 站找到该博主的个人空间，地址形如 `https://space.bilibili.com/546195`，末尾数字就是 **UID**。
2. 回到抖音博主主页，点「B站动态」，输入 UID，点「保存并查看」。
3. 关联关系保存在本机 `chrome.storage.local`，下次打开同一位抖音博主可直接查看。
4. 面板右上角依次是：刷新、关联设置、关闭；`Esc` 可先关闭图片灯箱，再关闭面板。

如果抖音主页头部还没渲染完成，扩展会先在右下角显示一个红色浮动入口；等头部出现后自动换回内联按钮。

## 实现要点

- Manifest V3：`content_scripts` 负责按钮与面板，`background.service_worker` 负责跨域请求。
- 抖音页面识别：读取 `location.pathname` 的 `/user/{sec_uid}`，用 `MutationObserver` + 定时器处理 SPA 路由和延迟渲染。
- 数据来源：B 站空间动态接口 `x/polymer/web-dynamic/v1/feed/space`。
- 风控处理：
  - 通过 `declarative_net_request` 为发往 `api.bilibili.com` 的请求补齐 `Referer` / `Origin`。
  - 通过 B 站指纹接口 `x/frontend/finger/spi` 领取 **buvid3 + buvid4 成对 cookie**（只有 buvid3 时接口经常返回空列表）。
  - 实现 WBI 签名（含 MD5），动态接口请求带 `wts` + `w_rid`。
  - 遇到风控 / 空列表时自动换一组指纹并重试一次；成功后缓存 90 秒。
- 面板 UI：`attachShadow({ mode: 'open' })`，所有样式封装在 Shadow DOM 内；图片使用 `referrerpolicy="no-referrer"` 直接加载 B 站 CDN。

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
- **抖音改版**：扩展依赖 `data-e2e="user-info"` 等页面标记。如果头部结构变化，内联按钮找不到时会自动退回右下角浮动按钮；需要恢复内联时更新 `content.js` 中的选择器。
- **广告拦截 / 隐私扩展**：可能拦截 B 站请求或 cookie，必要时为 `bilibili.com` 放行。
- 抖音页面偶尔会因自身原因白屏（非扩展导致），此时仍可通过右下角浮动入口打开面板。

## 目录结构

```
cross-platform/
├── extension/
│   ├── manifest.json      # MV3 配置
│   ├── background.js      # 指纹 cookie、WBI 签名、抓取、归一化、缓存
│   ├── content.js         # 按钮注入、SPA 路由、Shadow DOM 抽屉与卡片渲染
│   ├── rules.json         # DNR 请求头改写
│   └── icons/             # 16 / 48 / 128 PNG
├── docs/panel-preview.png # README 预览图
└── README.md
```

## 已验证

在 Edge 158（Chromium 内核）中加载未打包扩展，完成自动化验证：

- 抖音主页按钮注入（内联 88×33，圆角 12，抖音红/半透明白风格）
- 首次关联 UID、无效 UID 报错、更换 UID、解绑、重新关联
- 动态渲染（12 条）、加载更多（24 条）、图片灯箱、ESC 关闭
- 刷新、路由切换后按钮移除/重建、浮动入口与内联按钮自动切换
- 真实鼠标操作：面板内点击/输入/灯箱/关闭均正常，点击不会穿透到抖音（抖音页面收到的点击数为 0）
- 面板内滚动只滚动面板，不会带动背后的抖音页面
- 后台请求使用成对指纹后，多个 UID 均能稳定返回 12 条动态

## 免责声明

本项目仅供个人学习与自用，请遵守抖音与哔哩哔哩的服务条款。第三方页面结构或接口变化可能导致功能失效。
