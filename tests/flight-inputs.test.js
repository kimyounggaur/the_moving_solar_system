import test from 'node:test';
import assert from 'node:assert/strict';
import { createFlightKeyboard, isManualDirectionKey, viewDigit } from '../src/ui-extras.js';

test('directional takeover accepts piloting arrows from action buttons, not editors or browser shortcuts', () => {
  for (const code of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
    const direction = { code, target: { closest: () => null } };
    assert.equal(isManualDirectionKey(direction), true);
    assert.equal(isManualDirectionKey({ ...direction, repeat: true }), true);
    for (const flag of ['defaultPrevented', 'isComposing', 'altKey', 'ctrlKey', 'metaKey']) {
      assert.equal(isManualDirectionKey({ ...direction, [flag]: true }), false);
    }
    assert.equal(isManualDirectionKey({ ...direction, target: { isContentEditable: true } }), false);
    assert.equal(isManualDirectionKey({ ...direction, target: { closest: () => ({}) } }), false);
  }
  for (const code of ['Space', 'ShiftLeft', 'Digit4', 'KeyH']) {
    assert.equal(isManualDirectionKey({ code }), false);
  }
});

function fixture() {
  let time = 0;
  const keys = createFlightKeyboard(() => time);
  const press = (code, properties = {}) => keys.press({ code, key: code, ...properties });
  return { keys, press, advance: ms => { time += ms; } };
}

test('simultaneous thrust axes and opposing commands are independent of key repeats', () => {
  const { keys, press } = fixture();
  press('ArrowUp'); press('ArrowLeft'); press('Space');
  press('ArrowUp', { repeat: true });
  assert.deepEqual(keys.read(), { forward: 1, turn: -1, lift: 1 });
  press('ArrowDown'); press('ArrowRight');
  assert.deepEqual(keys.read(), { forward: 0, turn: 0, lift: 1 });
  keys.clear();
  press('ArrowUp', { repeat: true });
  assert.deepEqual(keys.read(), { forward: 0, turn: 0, lift: 0 });
});

test('both Shift keys share one hold and a shortcut suppresses descent through the last release', () => {
  const { keys, press, advance } = fixture();
  press('ShiftLeft'); advance(159);
  assert.equal(keys.read().lift, 0);
  press('ShiftRight'); advance(1);
  assert.equal(keys.read().lift, -1);
  press('Digit2', { key: '@', shiftKey: true });
  keys.release('ShiftLeft'); advance(400);
  assert.equal(keys.read().lift, 0);
  keys.release('ShiftRight'); press('ShiftRight'); advance(161);
  assert.equal(keys.read().lift, -1);
  press('Space');
  assert.equal(keys.read().lift, 0);
});

test('short Shift tap or early shortcut never descends, Num Lock determines keypad shortcuts', () => {
  const { keys, press, advance } = fixture();
  press('ShiftLeft'); advance(80); keys.release('ShiftLeft'); advance(200);
  assert.equal(keys.read().lift, 0);
  press('ShiftRight'); advance(30);
  press('Numpad4', { key: '4', shiftKey: true }); advance(400);
  assert.equal(keys.read().lift, 0);
  assert.equal(viewDigit({ code: 'Digit4', key: '$' }), '4');
  assert.equal(viewDigit({ code: 'Numpad4', key: '4' }), '4');
  assert.ok(!viewDigit({ code: 'Numpad4', key: 'ArrowLeft' }));
});
