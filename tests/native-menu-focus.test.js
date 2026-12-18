import test from 'node:test';
import assert from 'node:assert/strict';
import { installNativeMenuFocus } from '../src/native-menu-focus.js';

function fixture() {
  const listeners = new Map();
  const doc = {};
  const button = { closest: selector => selector === 'button' ? button : null };
  const panelClose = {};
  const summary = { closest: () => null, focus() { doc.activeElement = summary; } };
  const menu = {
    ownerDocument: doc, open: true,
    querySelector: () => summary,
    contains: target => [button, summary].includes(target),
    addEventListener: (name, fn) => listeners.set(name, fn),
  };
  installNativeMenuFocus(menu);
  return { menu, doc, button, summary, panelClose, emit: (name, event) => listeners.get(name)(event) };
}

test('in-place native menu command restores focus to its visible summary', () => {
  const { menu, doc, button, summary, emit } = fixture();
  doc.activeElement = button;
  emit('click', { target: button });
  assert.equal(menu.open, false);
  assert.equal(doc.activeElement, summary);
});

test('opening another panel preserves focus that already moved to its close control', () => {
  const { menu, doc, button, panelClose, emit } = fixture();
  doc.activeElement = panelClose;
  emit('click', { target: button });
  assert.equal(menu.open, false);
  assert.equal(doc.activeElement, panelClose);
});

test('focus can move freely between commands, and leaving the menu dismisses it', () => {
  const { menu, doc, button, summary, panelClose, emit } = fixture();
  doc.activeElement = summary;
  emit('click', { target: summary });
  assert.equal(menu.open, true);
  emit('focusout', { relatedTarget: button });
  assert.equal(menu.open, true);
  doc.activeElement = panelClose;
  emit('focusout', { relatedTarget: panelClose });
  assert.equal(menu.open, false);
  assert.equal(doc.activeElement, panelClose);
});
