import test from 'node:test';
import assert from 'node:assert/strict';
import 'vue';
import { DANMAKU_MESSAGE_SOURCE as source, getDanmakuHoverContext } from '../src/shared/danmaku.js';

test('悬停匹配嵌套抖音弹幕，B站只接受与标识一致的 UID', async () => {
  const events = {};
  const addEventListener = (name, fn) => { events[name] = fn; };
  const box = left => () => ({ left, right: left + 90, top: 0, bottom: 30, width: 90, height: 30 });
  const video = { currentTime: 2 };
  const leaf = { isConnected: true, textContent: '测试', getBoundingClientRect: box(0) };
  globalThis.window = { addEventListener, postMessage() {} };
  globalThis.document = {
    addEventListener,
    querySelectorAll: selector => selector === 'video' ? [video] : [
      { getBoundingClientRect: box(200) },
      { getBoundingClientRect: box(0), childElementCount: 1, querySelectorAll: () => [leaf] }
    ]
  };
  globalThis.requestAnimationFrame = fn => fn();
  const { state, setContext, picker, viewHoverUser, closePicker } = await import('../src/danmaku/composables/useDanmaku.js');
  const send = (type, payload) => events.message({ source: window, data: { source, type, payload } });
  setContext({ platform: 'douyin', id: '123456' });
  send('danmaku', { awemeId: '123456', data: { danmakus: [
    { text: '测试', user_id_str: '1234567890123456789', user_id: 123, offset_time: 2000 }
  ] } });
  events.mousemove({ clientX: 10, clientY: 10 });
  assert.equal(state.hover.visible, true);
  assert.equal(state.hover.userId, '1234567890123456789');
  const opened = [];
  let candidates = [];
  globalThis.chrome = { runtime: { sendMessage: async msg => {
    if (msg.type === 'cpa:open-tab') opened.push(msg.url);
    return { ok: true, data: { candidates, mid: candidates[0]?.mid } };
  } } };
  leaf.textContent = '同文';
  send('danmaku', { awemeId: '123456', data: { danmakus: [
    { text: '同文', danmaku_id: 'a', user_id: '101', offset_time: 0 },
    { text: '同文', danmaku_id: 'b', user_id: '202', offset_time: 11000 }
  ] } });
  const move = seconds => {
    video.currentTime = seconds;
    events.mousemove({ clientX: 10, clientY: 10 });
  };
  move(6);
  assert.equal(state.hover.userId, '101');
  move(12);
  assert.equal(state.hover.userId, '');
  await viewHoverUser();
  assert.match(state.hover.error, /同文/);
  assert.deepEqual(opened, []);
  leaf.closest = () => ({ dataset: { danmakuId: 'b' } });
  move(12);
  assert.equal(state.hover.userId, '202');
  window.postMessage = ({ payload }) => send('douyin-user-result', {
    ...payload, ok: true, user: { uid: '101', secUid: 'wrong' }
  });
  await viewHoverUser();
  assert.deepEqual(opened, []);
  assert.match(state.hover.error, /不一致/);
  // 推荐流换片不改 URL，下一条视频的弹幕可能已预加载。
  setContext(getDanmakuHoverContext('https://www.douyin.com/?recommend=1'));
  leaf.textContent = '推荐流';
  const card = { dataset: {} };
  leaf.closest = selector => selector.includes('data-aweme-id') ? card : null;
  for (const awemeId of ['111111', '222222']) {
    send('danmaku', { awemeId, data: { danmakus: [
      { text: '推荐流', danmaku_id: awemeId, user_id: awemeId, offset_time: 2000 }
    ] } });
  }
  move(3);
  assert.equal(state.hover.ambiguous, true);
  for (const id of ['111111', '222222']) {
    card.dataset.awemeId = id;
    move(3);
    assert.equal(state.hover.visible, true);
    assert.equal(state.hover.userId, id);
  }
  setContext({ platform: 'bilibili', aid: '123456' });
  send('bili-danmaku-hover', { midHash: '6939dc3c', uid: '123' });
  assert.equal(state.hover.uid, '');
  candidates = [{ mid: '49546492' }];
  await viewHoverUser();
  assert.equal(picker.open, true);
  assert.deepEqual(opened, []);
  closePicker();
  candidates = [{ mid: '3546855071811837' }, { mid: '589195805' }];
  send('bili-danmaku-hover', { midHash: 'ee1379ee' });
  await viewHoverUser();
  assert.equal(picker.candidates.length, 2);
  assert.deepEqual(opened, []);
  closePicker();
  send('bili-danmaku-hover', { midHash: '6939dc3c', uid: '49546492' });
  assert.equal(state.hover.uid, '49546492');
  await viewHoverUser();
  assert.deepEqual(opened, ['https://space.bilibili.com/49546492']);
});
