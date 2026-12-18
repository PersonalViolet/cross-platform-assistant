# 隐私政策 / Privacy Policy — 跨平台助手

最后更新 / Last updated: 2026-12-15

本隐私政策适用于 Chrome / Edge 扩展「跨平台助手」（下称“本扩展”）。
This Privacy Policy applies to the Chrome / Edge extension "Cross-Platform Assistant" (the "Extension").

## 1. 我们收集哪些数据

本扩展不收集、不上传任何个人数据到开发者或任何第三方统计服务器。本扩展不包含广告、分析或追踪代码。

The Extension does not collect or transmit any personal data to the developer or any third-party analytics server. It contains no advertising, analytics, or tracking code.

## 2. 本地保存的数据

你为某位抖音博主设置的跨平台主页关联（B 站 UID，以及可选的小红书、微博、快手、知乎主页 ID）保存在浏览器扩展存储中，仅存在于本机，不会同步到云端，也不会发送给开发者。其他平台的主页 ID 只用于在面板和弹窗里生成跳转链接，本扩展不会请求这些平台的接口。动态列表的短期缓存保存在浏览器会话内存中，关闭浏览器后自动清除。

The cross-platform creator links you configure (a Bilibili UID, plus optional Xiaohongshu / Weibo / Kuaishou / Zhihu profile IDs) are stored in local extension storage on your device only. They are never synced or sent to the developer. The other platforms' profile IDs are only used to build jump links in the panel and popup; the Extension never calls their APIs. Short-lived feed caches are kept in session memory and cleared when the browser closes.

## 3. 与 Bilibili 的通信

当你点击入口查看动态时，本扩展会直接向 `api.bilibili.com` 发送请求，请求中包含你填写的 B 站 UID 以及浏览器为 `bilibili.com` 保存的网络标识 cookie。为了让 B 站公开接口正常返回数据，本扩展可能为 `bilibili.com` 写入设备指纹 cookie（buvid3、buvid4、b_nut）。这些请求与你直接访问 B 站时浏览器发出的请求相同；本扩展不会读取或保存你的 B 站账号密码或其他登录凭证。

When you open the panel, the Extension sends requests directly to `api.bilibili.com`. These requests contain the Bilibili UID you entered and the network-identifier cookies your browser holds for `bilibili.com`. To keep Bilibili's public endpoints working, the Extension may set device-fingerprint cookies for `bilibili.com` (buvid3, buvid4, b_nut). These are the same kinds of requests your browser makes when you visit Bilibili directly. The Extension never reads or stores your Bilibili password or any other login credentials.

## 4. 与抖音的交互

本扩展在抖音博主主页显示跨平台动态入口；在抖音视频页显示「弹幕发送者」入口。弹幕功能会在页面内只读旁路读取抖音页面自身请求的弹幕接口响应（包含弹幕文本、出现时间与发送者的数字用户 ID），仅在当前页面的扩展面板中展示，不会修改页面请求，也不会把弹幕数据上传到任何服务器。当你点击「查看用户」时，扩展会使用页面自身的登录态向抖音请求该数字 ID 对应的公开用户资料（昵称、头像、sec_uid），用于生成主页链接。捕获的弹幕只保存在当前页面的内存里，离开页面或刷新后清除。

The Extension displays the cross-platform feed entry on Douyin creator profile pages, and the "danmaku sender" entry on Douyin video pages. The danmaku feature passively reads (read-only) the responses of the page's own danmaku API requests, including danmaku text, timing, and the sender's numeric user ID. It only displays them in the in-page Extension panel, never modifies page requests, and never uploads danmaku data to any server. Captured danmaku live only in page memory and are cleared when the page is refreshed or left.

## 5. 数据共享

除上述直接发往 `bilibili.com` 的请求、以及 B 站视频页的弹幕 / 用户名片请求外，本扩展不与任何第三方共享数据，也不销售任何数据。B 站视频页查看弹幕发送者时，扩展会向 `api.bilibili.com` 请求视频信息、弹幕分段，并在反查发送者时用候选 UID 请求用户名片接口确认账号是否存在；反查结果（UID、昵称、头像等公开资料）会缓存在本机 `chrome.storage.local`，可在卸载扩展时清除。

Apart from the direct requests to `bilibili.com` described above (including video info, danmaku segments, and sender cards on Bilibili video pages), the Extension does not share or sell data to any third party.

## 6. 数据保留与删除

关联关系保存在本机，可在抖音面板中「解除关联」逐条删除，也可在扩展弹窗管理页删除或清除全部本地数据；卸载扩展会一次性删除全部本地数据。

Creator links live on your device. You can delete them one by one via "解除关联" (unlink) in the panel, or manage / delete them in the extension popup. Uninstalling the Extension removes all local data at once.

## 7. 政策变更

如本政策发生变更，我们会更新本页面顶部的日期。

If this policy changes, the date at the top of this page will be updated.

## 8. 联系方式 / Contact

邮箱 / Email：esqaNN@163.com
