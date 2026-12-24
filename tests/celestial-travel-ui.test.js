import test from 'node:test';
import assert from 'node:assert/strict';
import { choiceHelp, travelText, travelActions } from '../src/celestial-travel-ui.js';
import { isManualDirectionKey } from '../src/ui-extras.js';

test('the choice explanation follows intent and the ship’s actual anchor', () => {
  assert.equal(choiceHelp('observe', false), '카메라로 가까이 봅니다. 우주선은 현재 위치를 유지합니다.');
  assert.equal(choiceHelp('observe', true), '카메라로 가까이 봅니다. 우주선은 계속 따라갑니다.');
  for (const anchored of [true, false]) {
    assert.equal(choiceHelp('navigate', anchored), '목표를 정한 뒤 직접 조종하세요.');
  }
});

test('the camera status distinguishes the pilot target, pending focus and free camera', () => {
  const state = { name: '토성', targetName: '화성' };
  assert.deepEqual(travelText(state), { status: '토성 가까이 보는 중', goal: '비행 목표 · 화성' });
  const settled = { ...state, phase: 'tracking' };
  assert.deepEqual(travelText(settled), { status: '관측 중 · 토성', goal: '비행 목표 · 화성' });
  assert.equal(travelText({ ...settled, targetName: '토성' }).goal, '');
  assert.equal(travelText({ ...settled, targetName: null }).goal, '비행 목표 없음');
  assert.deepEqual(travelText({ ...settled, free: true }), { status: '자유 관측', goal: '비행 목표 · 화성' });
});

test('IME compatibility key events never initiate direction takeover', () => {
  assert.equal(isManualDirectionKey({ code: 'ArrowDown', keyCode: 229 }), false);
});

test('the comet nucleus action is available only for an applicable settled body view', () => {
  const request = { phase: 'travel', previous: true, nucleusAction: true };
  const settled = { ...request, phase: 'tracking' };
  assert.deepEqual(travelActions(request, true), { skip: true, previous: false, nucleus: false });
  assert.deepEqual(travelActions(settled, true), { skip: false, previous: true, nucleus: true });
  assert.equal(travelActions(settled).nucleus, false, 'feature callback unavailable');
  assert.equal(travelActions({ ...settled, nucleusAction: false }, true).nucleus, false, 'faint / unavailable tail');
  assert.deepEqual(travelActions({ ...settled, free: true }, true), { skip: false, previous: true, nucleus: false });
});
