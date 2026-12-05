/**
 * 把 B 站动态接口的原始数据归一化成面板直接渲染的结构。
 * 这里完全是纯函数，方便单独测试。
 */

export function absUrl(url) {
  if (!url || typeof url !== 'string') return '';
  if (url.startsWith('//')) return `https:${url}`;
  if (url.startsWith('http://')) return `https://${url.slice(7)}`;
  return url;
}

function textOf(...values) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

function imageList(list, urlKey = 'url') {
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => {
      const raw = typeof item === 'string' ? item : item?.[urlKey];
      return { url: absUrl(raw) };
    })
    .filter((item) => item.url);
}

function collectImages(major) {
  const opusPics = imageList(major?.opus?.pics);
  const drawPics = imageList(major?.draw?.items, 'src');
  const articleCovers = imageList(major?.article?.covers, 'url').concat(
    imageList(major?.article?.covers)
  );
  const seen = new Set();
  return [...opusPics, ...drawPics, ...articleCovers].filter((item) => {
    if (seen.has(item.url)) return false;
    seen.add(item.url);
    return true;
  });
}

function normalizeArchive(archive) {
  if (!archive) return null;
  const cover = absUrl(archive.cover);
  const url = absUrl(archive.jump_url);
  if (!archive.title && !cover && !url) return null;
  return {
    title: archive.title || '',
    cover,
    url,
    duration: archive.duration_text || '',
    play: archive.stat?.play || '',
    danmaku: archive.stat?.danmaku || ''
  };
}

function normalizeLive(major) {
  const liveRcmd = major?.live_rcmd;
  if (!liveRcmd) return null;

  let content = null;
  try {
    content = typeof liveRcmd.content === 'string' ? JSON.parse(liveRcmd.content) : liveRcmd.content;
  } catch {
    content = null;
  }

  const play = content?.live_play;
  const common = major?.common;
  if (!play && !common) return null;

  return {
    title: play?.title || common?.title || 'B 站直播',
    cover: absUrl(play?.cover || common?.cover),
    url: absUrl(play?.jump_url || common?.jump_url),
    status: play?.live_status === 1 ? '直播中' : '未开播'
  };
}

export function labelFor(itemType, majorType) {
  const type = String(itemType || '').replace('DYNAMIC_TYPE_', '');
  if (type === 'FORWARD') return '转发';
  if (type === 'AV' || majorType === 'MAJOR_TYPE_ARCHIVE' || majorType === 'MAJOR_TYPE_PGC') {
    return '视频';
  }
  if (type === 'DRAW') return '图文';
  if (type === 'ARTICLE' || majorType === 'MAJOR_TYPE_ARTICLE') return '专栏';
  if (type === 'LIVE_RCMD' || majorType === 'MAJOR_TYPE_LIVE_RCMD') return '直播';
  if (type === 'WORD') return '文字';
  if (type === 'MUSIC') return '音频';
  return '动态';
}

export function normalizeItem(raw, depth = 0) {
  if (!raw || typeof raw !== 'object') return null;

  const modules = raw.modules || {};
  const author = modules.module_author || {};
  const dynamic = modules.module_dynamic || {};
  const major = dynamic.major || {};
  const majorType = major.type || '';
  const opus = major.opus || null;
  const article = major.article || null;

  const text = textOf(
    dynamic.desc?.text,
    opus?.summary?.text,
    article?.desc,
    major.common?.desc
  );

  const images = collectImages(major);
  const video = normalizeArchive(major.archive) || normalizeArchive(major.pgc);
  const live = normalizeLive(major);

  let articleCard = null;
  if (article) {
    const cover = imageList(article.covers)[0]?.url || '';
    if (article.title || article.desc || cover || article.jump_url) {
      articleCard = {
        title: article.title || '',
        desc: article.desc || '',
        cover,
        url: absUrl(article.jump_url)
      };
    }
  }

  let linkCard = null;
  if (!video && !live && !articleCard && !images.length && major.common) {
    const common = major.common;
    if (common.title || common.cover || common.jump_url) {
      linkCard = {
        title: common.title || common.desc || '',
        cover: absUrl(common.cover),
        url: absUrl(common.jump_url)
      };
    }
  }

  const url =
    absUrl(raw.basic?.jump_url) ||
    absUrl(opus?.jump_url) ||
    absUrl(video?.url) ||
    absUrl(article?.jump_url) ||
    absUrl(major?.pgc?.jump_url) ||
    absUrl(major?.common?.jump_url) ||
    (raw.id_str ? `https://t.bilibili.com/${raw.id_str}` : '');

  const orig = depth === 0 && raw.orig ? normalizeItem(raw.orig, 1) : null;

  return {
    id: String(raw.id_str || ''),
    label: labelFor(raw.type, majorType),
    url,
    pubTime: author.pub_time || '',
    pubTs: Number(author.pub_ts) || 0,
    text,
    topic: dynamic.topic?.name || '',
    images,
    video,
    live,
    article: articleCard,
    link: linkCard,
    orig: orig
      ? {
          authorName: orig.authorName || '',
          authorFace: orig.authorFace || '',
          label: orig.label,
          text: orig.text,
          images: orig.images,
          video: orig.video,
          live: orig.live,
          link: orig.link,
          url: orig.url
        }
      : null,
    stats: {
      like: Number(modules.module_stat?.like?.count) || 0,
      comment: Number(modules.module_stat?.comment?.count) || 0,
      forward: Number(modules.module_stat?.forward?.count) || 0
    },
    authorName: author.name || '',
    authorFace: absUrl(author.face)
  };
}

export function normalizeFeed(data) {
  const items = Array.isArray(data?.items) ? data.items : [];
  const firstAuthor = items[0]?.modules?.module_author || null;
  return {
    author: firstAuthor
      ? {
          name: firstAuthor.name || '',
          face: absUrl(firstAuthor.face),
          mid: firstAuthor.mid ? String(firstAuthor.mid) : ''
        }
      : null,
    items: items.map((item) => normalizeItem(item)).filter(Boolean),
    offset: data?.offset ? String(data.offset) : '',
    hasMore: Boolean(data?.has_more)
  };
}
