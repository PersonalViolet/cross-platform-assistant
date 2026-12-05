import assert from 'node:assert/strict';
import test from 'node:test';
import { absUrl, labelFor, normalizeFeed, normalizeItem } from '../src/background/normalize.js';

function videoItem() {
  return {
    id_str: '1001',
    type: 'DYNAMIC_TYPE_AV',
    modules: {
      module_author: {
        name: '测试UP',
        face: '//i0.hdslb.com/bfs/face/abc.jpg',
        pub_time: '12-01 10:00',
        pub_ts: 1700000000
      },
      module_dynamic: {
        desc: { text: '新视频来啦' },
        major: {
          type: 'MAJOR_TYPE_ARCHIVE',
          archive: {
            title: '测试视频',
            cover: 'http://i0.hdslb.com/cover.jpg',
            jump_url: '//www.bilibili.com/video/BV1xx',
            duration_text: '12:34',
            stat: { play: 12345, danmaku: 678 }
          }
        }
      },
      module_stat: {
        like: { count: 100000 },
        comment: { count: 5000 },
        forward: { count: 200 }
      }
    },
    basic: { jump_url: '//t.bilibili.com/1001' }
  };
}

function drawItem() {
  return {
    id_str: '1002',
    type: 'DYNAMIC_TYPE_DRAW',
    modules: {
      module_author: { name: '测试UP', pub_time: '12-01 09:00' },
      module_dynamic: {
        topic: { name: '摄影' },
        major: {
          type: 'MAJOR_TYPE_OPUS',
          opus: {
            summary: { text: '两张图' },
            jump_url: '//t.bilibili.com/1002',
            pics: [
              { url: '//i0.hdslb.com/a.jpg' },
              { url: '//i0.hdslb.com/a.jpg' },
              { url: 'http://i0.hdslb.com/b.jpg' }
            ]
          }
        }
      }
    }
  };
}

function forwardItem() {
  return {
    id_str: '1003',
    type: 'DYNAMIC_TYPE_FORWARD',
    modules: {
      module_author: { name: '测试UP' },
      module_dynamic: { desc: { text: '转发理由' }, major: {} }
    },
    basic: { jump_url: '//t.bilibili.com/1003' },
    orig: {
      id_str: '0999',
      type: 'DYNAMIC_TYPE_AV',
      modules: {
        module_author: { name: '原作者', face: 'http://i0.hdslb.com/b.jpg' },
        module_dynamic: {
          desc: { text: '原视频说明' },
          major: {
            type: 'MAJOR_TYPE_ARCHIVE',
            archive: {
              title: '原视频',
              cover: '//i0.hdslb.com/c.jpg',
              jump_url: '//www.bilibili.com/video/BV2'
            }
          }
        }
      }
    }
  };
}

function liveItem() {
  return {
    id_str: '1004',
    type: 'DYNAMIC_TYPE_LIVE_RCMD',
    modules: {
      module_author: { name: '测试UP' },
      module_dynamic: {
        major: {
          type: 'MAJOR_TYPE_LIVE_RCMD',
          live_rcmd: {
            content: JSON.stringify({
              live_play: {
                title: '直播间标题',
                cover: '//i0.hdslb.com/live.jpg',
                jump_url: '//live.bilibili.com/1',
                live_status: 1
              }
            })
          }
        }
      }
    }
  };
}

function articleItem() {
  return {
    id_str: '1005',
    type: 'DYNAMIC_TYPE_ARTICLE',
    modules: {
      module_author: { name: '测试UP' },
      module_dynamic: {
        major: {
          type: 'MAJOR_TYPE_ARTICLE',
          article: {
            title: '专栏标题',
            desc: '专栏摘要',
            covers: [{ url: '//i0.hdslb.com/art.jpg' }],
            jump_url: '//www.bilibili.com/read/cv1'
          }
        }
      }
    }
  };
}

function wordWithLinkItem() {
  return {
    id_str: '1006',
    type: 'DYNAMIC_TYPE_WORD',
    modules: {
      module_author: { name: '测试UP' },
      module_dynamic: {
        desc: { text: '分享一个链接' },
        major: {
          type: 'MAJOR_TYPE_COMMON',
          common: {
            title: '链接标题',
            cover: '//i0.hdslb.com/l.jpg',
            jump_url: '//www.bilibili.com/x'
          }
        }
      }
    }
  };
}

test('absUrl 补齐协议并统一 https', () => {
  assert.equal(absUrl('//i0.hdslb.com/a.jpg'), 'https://i0.hdslb.com/a.jpg');
  assert.equal(absUrl('http://i0.hdslb.com/a.jpg'), 'https://i0.hdslb.com/a.jpg');
  assert.equal(absUrl('https://i0.hdslb.com/a.jpg'), 'https://i0.hdslb.com/a.jpg');
  assert.equal(absUrl(''), '');
  assert.equal(absUrl(undefined), '');
});

test('labelFor 覆盖 B 站动态类型', () => {
  assert.equal(labelFor('DYNAMIC_TYPE_FORWARD'), '转发');
  assert.equal(labelFor('DYNAMIC_TYPE_AV'), '视频');
  assert.equal(labelFor('DYNAMIC_TYPE_DRAW'), '图文');
  assert.equal(labelFor('DYNAMIC_TYPE_ARTICLE'), '专栏');
  assert.equal(labelFor('DYNAMIC_TYPE_LIVE_RCMD'), '直播');
  assert.equal(labelFor('DYNAMIC_TYPE_WORD'), '文字');
  assert.equal(labelFor('DYNAMIC_TYPE_MUSIC'), '音频');
  assert.equal(labelFor(undefined, 'MAJOR_TYPE_ARCHIVE'), '视频');
  assert.equal(labelFor('DYNAMIC_TYPE_UNKNOWN'), '动态');
});

test('normalizeFeed 把原始接口数据映射成面板数据结构', () => {
  const feed = normalizeFeed({
    offset: 'next-page',
    has_more: true,
    items: [videoItem(), drawItem(), forwardItem(), liveItem(), articleItem(), wordWithLinkItem(), null]
  });

  assert.equal(feed.offset, 'next-page');
  assert.equal(feed.hasMore, true);
  assert.deepEqual(feed.author, {
    name: '测试UP',
    face: 'https://i0.hdslb.com/bfs/face/abc.jpg',
    mid: ''
  });
  assert.equal(feed.items.length, 6);
  assert.deepEqual(feed.items.map((item) => item.label), ['视频', '图文', '转发', '直播', '专栏', '文字']);

  const [video, draw, forward, live, article, word] = feed.items;

  // 视频投稿
  assert.equal(video.id, '1001');
  assert.equal(video.text, '新视频来啦');
  assert.equal(video.url, 'https://t.bilibili.com/1001');
  assert.deepEqual(video.video, {
    title: '测试视频',
    cover: 'https://i0.hdslb.com/cover.jpg',
    url: 'https://www.bilibili.com/video/BV1xx',
    duration: '12:34',
    play: 12345,
    danmaku: 678
  });
  assert.deepEqual(video.images, []);
  assert.deepEqual(video.stats, { like: 100000, comment: 5000, forward: 200 });
  assert.equal(video.authorFace, 'https://i0.hdslb.com/bfs/face/abc.jpg');
  assert.equal(video.pubTime, '12-01 10:00');
  assert.equal(video.pubTs, 1700000000);

  // 图文：图片去重 + http 升级 https
  assert.deepEqual(draw.images, [
    { url: 'https://i0.hdslb.com/a.jpg' },
    { url: 'https://i0.hdslb.com/b.jpg' }
  ]);
  assert.equal(draw.topic, '摄影');
  assert.equal(draw.url, 'https://t.bilibili.com/1002');

  // 转发：原动态只展开一层
  assert.equal(forward.orig.authorName, '原作者');
  assert.equal(forward.orig.label, '视频');
  assert.equal(forward.orig.video.title, '原视频');
  assert.equal(forward.orig.video.url, 'https://www.bilibili.com/video/BV2');
  assert.equal(forward.orig.orig, undefined);
  assert.equal(forward.url, 'https://t.bilibili.com/1003');

  // 直播：live_rcmd.content 是字符串，需要解析
  assert.equal(live.live.title, '直播间标题');
  assert.equal(live.live.status, '直播中');
  assert.equal(live.live.url, 'https://live.bilibili.com/1');
  assert.equal(live.url, 'https://t.bilibili.com/1004');

  // 专栏
  assert.equal(article.article.title, '专栏标题');
  assert.equal(article.article.desc, '专栏摘要');
  assert.equal(article.article.cover, 'https://i0.hdslb.com/art.jpg');
  assert.equal(article.url, 'https://www.bilibili.com/read/cv1');
  assert.equal(article.images.length, 1);

  // 文字 + 通用链接卡片
  assert.equal(word.link.title, '链接标题');
  assert.equal(word.link.cover, 'https://i0.hdslb.com/l.jpg');
  assert.equal(word.link.url, 'https://www.bilibili.com/x');
  assert.equal(word.url, 'https://www.bilibili.com/x');
});

test('normalizeItem 对空数据保持健壮', () => {
  assert.equal(normalizeItem(null), null);
  assert.equal(normalizeItem('nope'), null);

  const empty = normalizeItem({});
  assert.equal(empty.id, '');
  assert.equal(empty.url, '');
  assert.equal(empty.label, '动态');

  const item = normalizeItem({ id_str: '1' });
  assert.equal(item.id, '1');
  assert.equal(item.url, 'https://t.bilibili.com/1');
  assert.deepEqual(item.stats, { like: 0, comment: 0, forward: 0 });
  assert.equal(item.label, '动态');
});
