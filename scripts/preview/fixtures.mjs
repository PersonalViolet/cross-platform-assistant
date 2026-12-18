/**
 * 本地预览用的假数据。形状与 background/normalize.js 归一化后的 feed 完全一致，
 * 这样不用访问抖音 / B 站也能开发面板。
 */

function svgImage(label, from, to, width = 800, height = 600) {
  const font = Math.round(Math.min(width, height) / 8);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="${from}"/>
        <stop offset="1" stop-color="${to}"/>
      </linearGradient>
    </defs>
    <rect width="100%" height="100%" fill="url(#g)"/>
    <text x="50%" y="52%" text-anchor="middle" dominant-baseline="middle"
      fill="rgba(255,255,255,.92)" font-family="system-ui, sans-serif" font-size="${font}">${label}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const PALETTE = [
  ['#ff6b81', '#c0392b'],
  ['#4facfe', '#00f2fe'],
  ['#f9d423', '#ff4e50'],
  ['#a18cd1', '#fbc2eb'],
  ['#43e97b', '#38f9d7'],
  ['#fa709a', '#fee140'],
  ['#30cfd0', '#330867'],
  ['#ff9a9e', '#fecfef'],
  ['#667eea', '#764ba2']
];

const PHOTOS = PALETTE.map(([from, to], index) => svgImage(`图 ${index + 1}`, from, to));

const AVATAR = svgImage('UP', '#fe2c55', '#7b1fa2', 128, 128);

function baseItem(id, overrides = {}) {
  return {
    id: String(id),
    label: '文字',
    url: `https://t.bilibili.com/${id}`,
    pubTime: '4 小时前',
    pubTs: 1700000000,
    text: '',
    topic: '',
    images: [],
    video: null,
    live: null,
    article: null,
    link: null,
    orig: null,
    stats: { like: 2593, comment: 246, forward: 2 },
    authorName: '测试博主',
    authorFace: AVATAR,
    ...overrides
  };
}

function pageOne() {
  return {
    author: { name: '测试博主', face: AVATAR, mid: '546195' },
    offset: 'p2',
    hasMore: true,
    items: [
      baseItem(101, {
        label: '图文',
        topic: '摄影',
        text: '糖糖，周过得怎么样呢？给小然看看你们今天吃什么 🍬\n周三下午6点半，继续摸一小会儿测洲，糖来糖来【2026嘉然的画册动态表情包_你在干嘛】',
        images: PHOTOS.slice(0, 3).map((url) => ({ url })),
        stats: { like: 2593, comment: 246, forward: 2 }
      }),
      baseItem(102, {
        label: '视频',
        pubTime: '昨天 11:00',
        text: '这下真的聊爆了…',
        video: {
          title: '这下真的聊爆了…',
          cover: svgImage('视频封面', '#232946', '#4a54a8', 800, 450),
          url: 'https://www.bilibili.com/video/BV1xx411c7mD',
          duration: '02:39',
          play: '6.7万',
          danmaku: '344'
        },
        stats: { like: 9596, comment: 457, forward: 0 }
      }),
      baseItem(103, {
        label: '直播',
        pubTime: '2 小时前',
        live: {
          title: '深夜开播：随便聊聊',
          cover: svgImage('直播封面', '#2c003e', '#fe2c55', 800, 450),
          url: 'https://live.bilibili.com/1',
          status: '直播中'
        }
      }),
      baseItem(104, {
        label: '专栏',
        pubTime: '3 天前',
        article: {
          title: '关于最近的一些想法',
          desc: '写了一点关于创作节奏、选题和长期更新计划的想法，也回应了评论区问得比较多的几个问题。',
          cover: svgImage('专栏封面', '#0f2027', '#2c5364', 800, 400),
          url: 'https://www.bilibili.com/read/cv1'
        },
        images: [{ url: svgImage('专栏封面', '#0f2027', '#2c5364', 800, 400) }]
      }),
      baseItem(105, {
        label: '转发',
        text: '转发一下，这个方法确实好用。',
        orig: {
          authorName: '原博主',
          authorFace: AVATAR,
          label: '图文',
          text: '整理了一份效率工具清单，都是我自己在用的。',
          images: PHOTOS.slice(3, 5).map((url) => ({ url })),
          video: null,
          live: null,
          link: null,
          url: 'https://t.bilibili.com/999'
        }
      }),
      baseItem(106, {
        label: '文字',
        text: '今天的状态不错，晚上继续直播。',
        link: {
          title: '直播预约 · 跨平台助手',
          cover: svgImage('链接', '#1c1c28', '#3d3d5c', 400, 300),
          url: 'https://www.bilibili.com/video/BV1yy411c7mE'
        }
      }),
      baseItem(107, {
        label: '图文',
        pubTime: '5 天前',
        text: '一张图。',
        images: [{ url: PHOTOS[5] }],
        stats: { like: 1203, comment: 88, forward: 4 }
      }),
      baseItem(108, {
        label: '文字',
        pubTime: '6 天前',
        text: '最近在整理旧的视频素材，翻到很多以前没发过的片段。',
        stats: { like: 512, comment: 33, forward: 1 }
      }),
      baseItem(109, {
        label: '图文',
        pubTime: '1 周前',
        text: '九宫格测试。',
        images: PHOTOS.map((url) => ({ url })),
        stats: { like: 4521, comment: 210, forward: 12 }
      }),
      baseItem(110, {
        label: '视频',
        pubTime: '1 周前',
        video: {
          title: '一次失败的开箱',
          cover: svgImage('视频封面', '#42275a', '#734b6d', 800, 450),
          url: 'https://www.bilibili.com/video/BV1zz411c7mF',
          duration: '10:02',
          play: '2.1万',
          danmaku: '120'
        },
        stats: { like: 2100, comment: 300, forward: 8 }
      }),
      baseItem(111, {
        label: '转发',
        pubTime: '1 周前',
        text: '原视频很好笑。',
        orig: {
          authorName: '另一位UP',
          authorFace: AVATAR,
          label: '视频',
          text: '',
          images: [],
          video: {
            title: '笑死，根本停不下来',
            cover: svgImage('原视频', '#2b1055', '#7597de', 800, 450),
            url: 'https://www.bilibili.com/video/BV1aa411c7mG',
            duration: '03:12',
            play: '12.3万',
            danmaku: '999'
          },
          live: null,
          link: null,
          url: 'https://www.bilibili.com/video/BV1aa411c7mG'
        }
      }),
      baseItem(112, {
        label: '文字',
        pubTime: '2 周前',
        text: '周末愉快。',
        topic: '日常',
        stats: { like: 302, comment: 12, forward: 0 }
      })
    ]
  };
}

function pageTwo() {
  return {
    author: { name: '测试博主', face: AVATAR, mid: '546195' },
    offset: '',
    hasMore: false,
    items: Array.from({ length: 12 }, (_, index) => {
      const id = 113 + index;
      const withImage = index % 3 === 0;
      return baseItem(id, {
        label: withImage ? '图文' : '文字',
        pubTime: `${index + 3} 周前`,
        text: `这是第 ${index + 13} 条动态，用来测试「加载更多」的分页合并。`,
        images: withImage ? [{ url: PHOTOS[index % PHOTOS.length] }] : [],
        stats: { like: 100 + index, comment: index, forward: index % 5 }
      });
    })
  };
}

function danmakuFixture() {
  return {
    platform: 'bilibili',
    video: {
      bvid: 'BV1xx411c7mD',
      aid: '123',
      cid: '456',
      title: '本地预览：测试视频',
      page: 1,
      pages: 1,
      duration: 700
    },
    items: [
      {
        id: 'd1',
        content: '前方高能',
        progress: 500,
        mode: 1,
        color: 16777215,
        ctime: 1700000000,
        midHash: '6939dc3c',
        mid: '49546492',
        senderKey: 'mid:49546492'
      },
      {
        id: 'd2',
        content: '这个发送者能被反查到 UID',
        progress: 1500,
        mode: 1,
        color: 16777215,
        ctime: 1700000100,
        midHash: '6939dc3c',
        mid: '49546492',
        senderKey: 'mid:49546492'
      },
      {
        id: 'd3',
        content: '较新账号的 midHash 可能无法反查',
        progress: 3200,
        mode: 1,
        color: 16777215,
        ctime: 1700000200,
        midHash: 'deadbeef',
        mid: '',
        senderKey: 'hash:deadbeef'
      }
    ],
    total: 3
  };
}

export function createFixtures() {
  return {
    page1: pageOne(),
    page2: pageTwo(),
    danmaku: danmakuFixture(),
    biliUser: {
      mid: '49546492',
      name: '测试发送者',
      face: AVATAR,
      sign: '本地预览用弹幕发送者',
      level: 5,
      fans: 10
    }
  };
}

export { AVATAR };
