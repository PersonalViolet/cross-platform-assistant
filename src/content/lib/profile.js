/** 从抖音 SPA 的地址里识别博主主页。 */
const PROFILE_RE = /^\/user\/([^/?#]+)/;

/**
 * @returns {{ secUid: string, nickname: string } | null}
 */
export function getProfile() {
  const match = location.pathname.match(PROFILE_RE);
  if (!match) return null;

  const secUid = decodeURIComponent(match[1]);
  let nickname = document.title || '';
  nickname = nickname.split('的抖音')[0].split(' - 抖音')[0].trim();
  if (!nickname || nickname === '抖音') nickname = '这位博主';

  return { secUid, nickname };
}
