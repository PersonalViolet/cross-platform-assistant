/** 抖音 sec_uid → B 站 UID 的关联关系，保存在 chrome.storage.local。 */
const MAP_KEY = 'dyBiliMap';

export async function readMap() {
  try {
    const stored = await chrome.storage.local.get(MAP_KEY);
    return stored[MAP_KEY] && typeof stored[MAP_KEY] === 'object' ? stored[MAP_KEY] : {};
  } catch {
    return {};
  }
}

export async function saveMapping(secUid, uid) {
  const map = await readMap();
  map[secUid] = { uid: String(uid), updatedAt: Date.now() };
  await chrome.storage.local.set({ [MAP_KEY]: map });
}

export async function deleteMapping(secUid) {
  const map = await readMap();
  delete map[secUid];
  await chrome.storage.local.set({ [MAP_KEY]: map });
}

/** @returns {Promise<{ uid: string } | null>} */
export async function loadMapping(secUid) {
  const map = await readMap();
  return map[secUid]?.uid ? { uid: String(map[secUid].uid) } : null;
}
