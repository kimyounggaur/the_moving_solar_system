import test from 'node:test';
import assert from 'node:assert/strict';
import {positionOf, amount, minutesText, signedText, bandText, chanceOf, chanceWhy} from '../src/time-ruler/time-ruler.js';
test('shared ruler places 7-minute ticks on the ±21-minute scale',()=>{
  assert.equal(positionOf(-21),0); assert.equal(positionOf(0),50);assert.equal(positionOf(21),100);
  assert.ok(Math.abs(positionOf(3.5)-positionOf(-3.5)-100/6)<1e-9);
});
test('shared Korean labels use one decimal but omit trailing zero',()=>{
  assert.equal(amount(4.04),'4');assert.equal(minutesText(4.5),'4.5분');assert.equal(signedText(-8.6),'8.6분 일찍');
  assert.equal(signedText(0),'0분');assert.equal(bandText(0,2),'0~2분 늦게');assert.equal(bandText(-1,1),'1분 일찍~1분 늦게');
});
test('overlap gives the displayed fictional model probability',()=>{
  assert.equal(chanceOf(7),.25);assert.equal(chanceOf(0),0);assert.ok(Math.abs(chanceOf(.3)-.3/28)<1e-9);
  assert.equal(chanceWhy(.3),'띠 28분 중 0.3분이 겹쳐요');assert.equal(chanceOf(-1),0);
});
