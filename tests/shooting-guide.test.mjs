import assert from 'node:assert/strict';
import { test } from 'node:test';
import { trackShot } from '../src/auto-capture.js';
import { analyzeLight, recommendAngle, recommendPose, recommendZoom, screenRoll } from '../src/shooting-guide.js';

const sample = { aligned: true, score: 96, light: 'good', anchor: { x: 0.5, y: 0.35 }, scale: 0.25 };

test('aligned and well-lit composition must stay steady across fresh frames for 1.2 seconds', () => {
  let hold = trackShot(null, sample, 0);
  hold = trackShot(hold, sample, 600);
  assert.equal(hold.ready, false);
  assert.equal(hold.progress, 0.5);
  assert.equal(trackShot(hold, sample, 1200).ready, true);
  assert.equal(trackShot(hold, { ...sample, anchor: { x: 0.56, y: 0.35 } }, 1200).progress, 0);
  assert.equal(trackShot(hold, { ...sample, scale: 0.30 }, 1200).progress, 0);
  assert.equal(trackShot(hold, sample, 1600).progress, 0);
});

test('missing, poor, or tilted frames disqualify automatic capture', () => {
  for (const frame of [null, { ...sample, aligned: false }, { ...sample, score: 87 },
    { ...sample, light: 'dark' }, { ...sample, roll: null }, { ...sample, roll: -3.1 }]) {
    assert.equal(trackShot(trackShot(null, sample, 0), frame, 500), null);
  }
  assert(trackShot(null, { ...sample, roll: 2 }, 0));
});

test('roll follows the displayed screen and is undefined near a flat surface', () => {
  assert.equal(screenRoll(90, 0, 0), 0);
  assert.equal(screenRoll(0, -90, 90), 0);
  assert.equal(screenRoll(0, 90, 270), 0);
  assert(screenRoll(74, 35, 0) < -8);
  assert.equal(screenRoll(4, 0, 0), null);
  assert.equal(screenRoll(null, 0, 0), null);
});

test('lighting classifies underexposure, backlight, overexposure and normal exposure', () => {
  const region = { x: 0.5, y: 0, w: 0.5, h: 1 };
  const scene = (background, face) => ({ width: 2, height: 1,
    data: [background, background, background, 255, face, face, face, 255] });
  assert.equal(analyzeLight(scene(60, 60), region).kind, 'dark');
  assert.equal(analyzeLight(scene(230, 100), region).kind, 'backlit');
  assert.equal(analyzeLight(scene(125, 249), region).kind, 'bright');
  assert.equal(analyzeLight(scene(118, 128), region).kind, 'good');
});

test('angle, pose and zoom recommendations match the frame and device capabilities', () => {
  const scale = { value: 0.08, min: 0.13, max: 0.47 };
  assert.match(recommendZoom(scale, 1, { min: 1, max: 1.5, step: 0.1 }), /1\.5배.*가까이/);
  assert.match(recommendZoom({ ...scale, value: 0.62 }), /멀어져/);
  assert.match(recommendAngle({ anchor: { y: 0.47 }, target: { y: 0.35 } }), /아래/);
  assert.match(recommendAngle(null, -6), /수평/);
  assert.match(recommendPose([{ x: 0.3, y: 0.5 }, { x: 0.6, y: 0.6 }], 480, 400), /높이/);
  assert.match(recommendPose(null, 480, 400), /상반신/);
});
