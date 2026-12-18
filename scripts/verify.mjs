import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * 构建产物自检：确认 dist/ 可以直接「加载已解压的扩展程序」。
 *
 *   npm run build && npm run verify
 */

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');

const errors = [];
const info = [];

const fail = (message) => errors.push(message);

async function exists(relativePath) {
  try {
    await stat(path.join(dist, relativePath));
    return true;
  } catch {
    return false;
  }
}

async function pngSize(file) {
  const buffer = await readFile(file);
  const isPng = buffer.toString('ascii', 1, 4) === 'PNG';
  if (!isPng) throw new Error('不是 PNG 文件');
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

async function main() {
  let manifest;
  try {
    manifest = JSON.parse(await readFile(path.join(dist, 'manifest.json'), 'utf8'));
  } catch {
    console.error('找不到 dist/manifest.json，请先运行 npm run build');
    process.exit(1);
  }

  const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));

  if (manifest.manifest_version !== 3) fail('manifest_version 必须为 3');
  if (manifest.version !== pkg.version) {
    fail(`manifest.version (${manifest.version}) 与 package.json (${pkg.version}) 不一致`);
  }

  // 图标：必须真实存在且尺寸正确（Chrome 不会自动缩放）
  for (const size of ['16', '48', '128']) {
    const relativePath = manifest.icons?.[size];
    if (!relativePath) {
      fail(`manifest.icons 缺少 ${size}px 图标`);
      continue;
    }
    if (!(await exists(relativePath))) {
      fail(`图标文件不存在：${relativePath}`);
      continue;
    }
    const { width, height } = await pngSize(path.join(dist, relativePath));
    if (width !== Number(size) || height !== Number(size)) {
      fail(`图标 ${relativePath} 尺寸应为 ${size}×${size}，实际 ${width}×${height}`);
    }
  }

  // Service Worker
  const serviceWorker = manifest.background?.service_worker;
  if (!serviceWorker) fail('缺少 background.service_worker');
  else if (!(await exists(serviceWorker))) fail(`service worker 不存在：${serviceWorker}`);
  if (manifest.background?.type === 'module') {
    fail('service worker 不应声明 type: module（构建产物是 IIFE）');
  }

  // 内容脚本
  const contentScripts = manifest.content_scripts || [];
  if (!contentScripts.length) fail('缺少 content_scripts');
  for (const entry of contentScripts) {
    for (const js of entry.js || []) {
      if (!(await exists(js))) fail(`content script 不存在：${js}`);
    }
    for (const css of entry.css || []) {
      if (!(await exists(css))) fail(`content script 样式不存在：${css}`);
    }
    if (!(entry.matches || []).includes('https://www.douyin.com/*')) {
      fail('content_scripts.matches 未包含 https://www.douyin.com/*');
    }
  }

  // DNR 规则
  for (const resource of manifest.declarative_net_request?.rule_resources || []) {
    if (!(await exists(resource.path))) {
      fail(`DNR 规则文件不存在：${resource.path}`);
      continue;
    }
    try {
      const rules = JSON.parse(await readFile(path.join(dist, resource.path), 'utf8'));
      if (!Array.isArray(rules) || !rules.length) fail(`${resource.path} 不是非空的 DNR 规则数组`);
    } catch (error) {
      fail(`${resource.path} 不是合法 JSON：${error.message}`);
    }
  }

  // 弹窗管理页
  const popup = manifest.action?.default_popup;
  if (!popup) {
    fail('缺少 action.default_popup');
  } else if (!(await exists(popup))) {
    fail(`弹窗页面不存在：${popup}`);
  } else {
    const html = await readFile(path.join(dist, popup), 'utf8');
    if (!html.includes('popup.js')) fail(`${popup} 未引用 popup.js`);
  }

  // 所有入口都必须是经典脚本：MV3 的 content_scripts 不支持 ESM
  for (const file of ['content.js', 'danmaku.js', 'danmaku-hook.js', 'background.js', 'popup.js']) {
    if (!(await exists(file))) {
      fail(`缺少构建产物：${file}`);
      continue;
    }
    const code = await readFile(path.join(dist, file), 'utf8');

    try {
      // 只编译不执行：能通过说明没有 import/export 语法
      new Function(code);
    } catch (error) {
      fail(`${file} 不能作为经典脚本解析：${error.message}`);
    }

    if (/\beval\s*\(/.test(code)) fail(`${file} 包含 eval，会被扩展 CSP 拦截`);
    if (/\bnew Function\s*\(/.test(code)) fail(`${file} 包含 new Function，会被扩展 CSP 拦截`);
    if (/\bimport\s*\(/.test(code)) fail(`${file} 包含动态 import`);
    if (/process\.env/.test(code)) fail(`${file} 残留 process.env，运行时可能报错`);

    info.push(`${file}: ${(Buffer.byteLength(code) / 1024).toFixed(1)} KB`);
  }

  // 产物目录里不该出现开发辅助文件
  const entries = await readdir(dist);
  for (const name of entries) {
    if (name.endsWith('.map')) fail(`dist 中存在 sourcemap：${name}`);
    if (name === 'node_modules' || name === '.vite') fail(`dist 中存在开发产物：${name}`);
  }

  if (errors.length) {
    console.error(`✗ 校验失败（${errors.length} 项）`);
    for (const error of errors) console.error(`  - ${error}`);
    process.exit(1);
  }

  console.log('✓ dist/ 校验通过');
  for (const line of info) console.log(`  · ${line}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
