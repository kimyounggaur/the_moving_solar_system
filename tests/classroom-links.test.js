import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseClassroomLink } from '../src/classroom-links.js';
test('KST and UTC links preserve the same moment, including numeric offsets', () => {
  const utcMs = Date.UTC(2028, 11, 31, 16, 51);
  for (const date of ['2029-01-01T01:51','2029-01-01T01:51%2B09:00','2028-12-31T16:51Z','2028-12-31T11:51-05:00']) {
    assert.deepEqual(parseClassroomLink('?date=' + date + '&view=earth-moon'), {view:'earth-moon',utcMs});
  }
  assert.deepEqual(parseClassroomLink('?go=mars'), {go:'mars'});
  assert.deepEqual(parseClassroomLink('?lesson=moon-phases'), {lesson:'moon-phases'});
});
test('malformed, contradictory, duplicate, and capture requests never start a lesson', () => {
  for (const query of ['?t=0&go=mars','?capture&go=mars','?view=unknown','?go=mars&go=mars',
    '?go=unknown','?go=__proto__','?go=mars&lesson=moon-phases','?lesson=__proto__',
    '?go=mars&view=earth-moon','?go=mars&date=2028-12-31T16:51Z','?date=2027-02-29T12:00',
    '?date=2027-02-29T12:00&view=earth-moon','?view=earth-moon&date=2071-01-01T00:00Z',
    '?date=1980-01-01T00:00&view=earth-moon','?view=earth-moon&date=2028-01-01T24:00',
    '?view=earth-moon&date=2028-01-01T00:60Z','?date=2029-01-01T01:51%2B16:00&view=earth-moon',
    '?date=%3Cscript%3E&view=earth-moon']) assert.equal(parseClassroomLink(query), null, query);
});
test('teacher page only links to validated local scenes', () => {
  const html = readFileSync(new URL('../public/teacher.html',import.meta.url),'utf8');
  const links = [...html.matchAll(/href="\.\/(\?[^"]+)"/g)];
  assert.ok(links.length >= 8);
  for (const [,query] of links) assert.ok(parseClassroomLink(query.replaceAll('&amp;', '&')), query);
});

test('absolute shared instants also have to fit the classroom KST picker',()=>{
  assert.equal(parseClassroomLink('?view=light&date=2070-12-31T15:00Z'),null);
  assert.equal(parseClassroomLink('?view=light&date=2070-12-31T14:59Z').utcMs,Date.parse('2070-12-31T23:59+09:00'));
});

test('comet escort classroom links are explicit and do not bypass capture or conflicts', () => {
  for (const lesson of ['comet-escort', 'comet-escort-3']) {
    assert.deepEqual(parseClassroomLink('?lesson=' + lesson), {lesson});
    for (const suffix of ['&capture=1','&lesson=moon-phases','&go=mars','&date=2027-01-01T12:00']) {
      assert.equal(parseClassroomLink('?lesson=' + lesson + suffix), null);
    }
  }
  assert.equal(parseClassroomLink('?lesson=comet-escort-4'), null);
});
