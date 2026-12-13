import test from 'node:test';
import assert from 'node:assert/strict';
import { placeCoach, lessons } from '../src/coach-mark.js';
test('eight unique safe flight experiences', () => {
  assert.equal(new Set(lessons.map(s => s.id)).size, 8);
});
test('coach respects safe viewport and does not obscure its target', () => {
  for (const [w,h] of [[320,568],[390,844],[844,390],[1280,800]]) {
    const box = { left: 12, top: 18, right:w-12, bottom:h-16 };
    for (const left of [14, w-102, w/2-50]) for (const top of [20, h-65, h/2-22]) {
      const t = { left, top, right:left+90, bottom:top+44 };
      const pos = placeCoach(t, 230, 66, box);
      assert.ok(pos.x >= box.left && pos.x+230 <= box.right && pos.y >= box.top && pos.y+66 <= box.bottom);
      assert.ok(pos.x >= t.right || pos.x+230 <= t.left || pos.y >= t.bottom || pos.y+66 <= t.top);
    }
  }
});

test('wait for a visible opener, respect cancellation and never select the destination', async () => {
  const trace = [];
  let ready = false;
  const control = {
    disabled: false,
    closest: () => null,
    getClientRects: () => ready ? [{}] : [],
    getAttribute: () => 'false',
    focus: () => trace.push('focus'),
    click: () => trace.push('open'),
  };
  globalThis.document = { querySelector: selector => {
    assert.ok(['#ship-view-toggle','#kuiper-warp-open'].includes(selector));
    return control;
  } };
  globalThis.getComputedStyle = () => ({ visibility:'visible' });
  globalThis.requestAnimationFrame = callback => {
    ready = true;
    trace.push('layout');
    callback();
  };
  try {
    for (const id of ['camera','warp']) {
      ready = false;
      trace.length = 0;
      const task = new AbortController();
      const lesson = lessons.find(item => item.id === id);
      await lesson.prepare({}, task.signal);
      assert.deepEqual(trace, ['layout','focus','open']);
      trace.length = 0;
      task.abort();
      await lesson.prepare({},task.signal);
      assert.deepEqual(trace, []);
    }
  } finally {
    delete globalThis.document;
    delete globalThis.getComputedStyle;
    delete globalThis.requestAnimationFrame;
  }
});
