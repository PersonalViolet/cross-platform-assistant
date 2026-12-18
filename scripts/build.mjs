import { watch as watchFs } from 'node:fs';
import { cp, mkdir, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import vue from '@vitejs/plugin-vue';

/**
 * 构建 Chrome / Edge 扩展。
 *
 * MV3 的 content_scripts 只能加载经典脚本（不能用 ESM import），
 * 所以这里分别把 content 和 service worker 打成两个自包含的 IIFE 文件，
 * 再把 manifest / rules / icons 原样拷到 dist/。
 *
 *   node scripts/build.mjs          一次性构建
 *   node scripts/build.mjs --watch  监听源码变化（配合 chrome://extensions 的刷新按钮）
 */

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'src');
const distDir = path.join(root, 'dist');
const watch = process.argv.includes('--watch');

const STATIC_FILES = [
  { from: 'manifest.json', to: 'manifest.json' },
  { from: 'rules.json', to: 'rules.json' },
  { from: 'popup/popup.html', to: 'popup.html' }
];
const STATIC_DIRS = ['icons'];

const TARGETS = [
  {
    entry: 'src/content/index.js',
    name: 'CrossPlatformAssistantContent',
    fileName: 'content.js'
  },
  {
    entry: 'src/background/index.js',
    name: 'CrossPlatformAssistantBackground',
    fileName: 'background.js'
  },
  {
    entry: 'src/popup/main.js',
    name: 'CrossPlatformAssistantPopup',
    fileName: 'popup.js'
  },
  {
    entry: 'src/danmaku/index.js',
    name: 'CrossPlatformAssistantDanmaku',
    fileName: 'danmaku.js'
  },
  {
    entry: 'src/danmaku/hook.js',
    name: 'CrossPlatformAssistantDanmakuHook',
    fileName: 'danmaku-hook.js'
  }
];

function createConfig(target) {
  return {
    configFile: false,
    root,
    logLevel: 'info',
    plugins: [vue()],
    resolve: {
      alias: { '@': srcDir }
    },
    define: {
      // lib 模式不会自动替换 NODE_ENV，必须显式定义，否则扩展里会引用不存在的 process
      'process.env.NODE_ENV': JSON.stringify('production'),
      __VUE_OPTIONS_API__: 'true',
      __VUE_PROD_DEVTOOLS__: 'false',
      __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false'
    },
    build: {
      outDir: distDir,
      emptyOutDir: false,
      target: 'chrome120',
      minify: false,
      sourcemap: false,
      cssCodeSplit: false,
      reportCompressedSize: false,
      lib: {
        entry: path.join(root, target.entry),
        name: target.name,
        formats: ['iife'],
        fileName: () => target.fileName
      },
      watch: watch ? {} : null
    }
  };
}

async function copyStatic() {
  await mkdir(distDir, { recursive: true });

  for (const file of STATIC_FILES) {
    await cp(path.join(srcDir, file.from), path.join(distDir, file.to));
  }
  for (const dir of STATIC_DIRS) {
    await cp(path.join(srcDir, dir), path.join(distDir, dir), { recursive: true });
  }

  // manifest 里的版本号以 src/manifest.json 为准，这里只做一致性提示
  const [manifest, pkg] = await Promise.all([
    readFile(path.join(srcDir, 'manifest.json'), 'utf8').then(JSON.parse),
    readFile(path.join(root, 'package.json'), 'utf8').then(JSON.parse)
  ]);
  if (manifest.version !== pkg.version) {
    console.warn(
      `[build] manifest.version (${manifest.version}) 与 package.json version (${pkg.version}) 不一致`
    );
  }
}

function watchStatic() {
  let timer = null;
  const copySoon = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      copyStatic().catch((error) => console.error('[build] 拷贝静态文件失败', error));
    }, 250);
  };

  try {
    watchFs(srcDir, { recursive: true }, (_event, filename) => {
      if (!filename || /\.[cm]?[jt]sx?$|\.vue$|\.css$/.test(filename)) return;
      copySoon();
    });
  } catch (error) {
    console.warn('[build] 无法监听静态文件变化，修改 manifest / icons 后请手动重启构建', error.message);
  }
}

async function main() {
  await rm(distDir, { recursive: true, force: true });
  await copyStatic();

  const watchers = [];

  for (const target of TARGETS) {
    const result = await build(createConfig(target));
    if (watch && result && typeof result.on === 'function') {
      watchers.push(result);
      result.on('event', (event) => {
        if (event.code === 'END') {
          console.log(`[build] ${target.fileName} 已更新`);
        }
      });
      result.on('error', (error) => console.error(`[build] ${target.fileName} 构建失败`, error));
    }
  }

  if (watch) {
    watchStatic();
    console.log('\n[build] 监听中：改动源码后到 chrome://extensions 点刷新即可（刷新抖音页面生效）');
    const close = async () => {
      await Promise.all(watchers.map((watcher) => Promise.resolve(watcher.close())));
      process.exit(0);
    };
    process.on('SIGINT', close);
    process.on('SIGTERM', close);
    return;
  }

  console.log(`\n[build] 扩展已生成：${path.relative(root, distDir)}/`);
}

main().catch((error) => {
  console.error('[build] 构建失败', error);
  process.exitCode = 1;
});
