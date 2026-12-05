/**
 * chrome.storage.session 的薄封装：service worker 随时会被回收，
 * 所有跨事件的状态都必须落在 storage 里，不能放在模块变量上。
 */

export async function readSession(key) {
  try {
    const stored = await chrome.storage.session.get(key);
    return stored?.[key] ?? null;
  } catch {
    return null;
  }
}

export async function writeSession(key, value) {
  try {
    await chrome.storage.session.set({ [key]: value });
  } catch {
    // 忽略：缓存写失败不应该影响主流程
  }
}
