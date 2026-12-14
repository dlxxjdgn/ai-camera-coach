import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluateComposition, locateSubject } from '../src/composition.js';

const box = (x, y, width, height) => ({ boundingBox: { originX: x, originY: y, width, height } });
const faceAt = (x, y, height = 200) => box(x - height / 2, y - height * 0.42, height, height);
const analyze = (faces, pose) => evaluateComposition(locateSubject(faces, pose, 1000, 1000));

test('a centered portrait scores higher than a subject at the frame edge', () => {
  const centered = analyze([faceAt(500, 350)]);
  const edge = analyze([faceAt(115, 165)]);
  assert.equal(centered.score, 100);
  assert.equal(centered.guidance, '구도를 유지하세요.');
  assert(edge.score < centered.score);
  assert.match(edge.guidance, /왼쪽 · 위/);
  assert.match(analyze([faceAt(870, 690)]).guidance, /오른쪽 · 아래/);
});

test('distance coaching distinguishes a small face from a cropped close-up', () => {
  assert.match(analyze([faceAt(500, 350, 80)]).guidance, /가까이/);
  assert.match(analyze([faceAt(500, 350, 600)]).guidance, /멀리/);
});

test('an unrelated large face does not override the detected pose', () => {
  const pose = [{ x: 0.3, y: 0.35, visibility: 0.9 }];
  const subject = locateSubject([faceAt(300, 345, 160), faceAt(760, 450, 350)], pose, 1000, 1000);
  assert.equal(subject.people, 1);
  assert.equal(subject.faces, 2);
  assert.equal(subject.anchor.x, 0.3);
  assert.equal(locateSubject([faceAt(760, 450)], pose, 1000, 1000).face, null);
});

test('high-confidence shoulders provide a framing anchor when the face is absent', () => {
  const pose = [];
  pose[11] = { x: 0.38, y: 0.47, visibility: 0.8 };
  pose[12] = { x: 0.62, y: 0.47, visibility: 0.8 };
  assert.equal(analyze([], pose).score, 100);
  assert.equal(analyze([box(10, 10, 0, 0)]), null);
  assert.equal(analyze([], [{ x: 0.5, y: 0.35, visibility: 0.1 }]), null);
});

test('small movements near a column boundary do not switch the target immediately', () => {
  const first = analyze([faceAt(414, 350)]);
  const near = locateSubject([faceAt(435, 350)], undefined, 1000, 1000);
  const next = evaluateComposition(near, first);
  assert.equal(first.target.x, 1 / 3);
  assert.equal(next.target.x, first.target.x);
});
