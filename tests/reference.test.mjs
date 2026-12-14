import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchReference, referenceTarget } from '../src/reference.js';

const face = (x, y, value = 0.25) => ({ anchor: { x, y }, face: {}, scale: { value } });
const ref = referenceTarget(face(0.2, 0.4));

test('reference mode can match an off-center target exactly', () => {
  const result = matchReference(face(0.2, 0.4), ref);
  assert.equal(result.score, 100);
  assert.equal(result.aligned, true);
  assert.deepEqual(result.target, { x: 0.2, y: 0.4 });
});

test('reference mismatch guides camera direction and subject size', () => {
  assert.match(matchReference(face(0.35, 0.2), ref).guidance, /오른쪽 · 위/);
  assert.match(matchReference(face(0.2, 0.4, 0.15), ref).guidance, /가까이/);
  assert.match(matchReference(face(0.2, 0.4, 0.4), ref).guidance, /멀어져/);
});

test('missing or incomparable landmarks do not produce an automatic capture match', () => {
  assert.equal(referenceTarget({ anchor: null }), null);
  assert.equal(matchReference({ anchor: null }, ref), null);
  const result = matchReference({ ...face(0.2, 0.4), face: null }, ref);
  assert.equal(result.aligned, false);
  assert.equal(result.zoomScale, null);
  assert.match(result.guidance, /얼굴/);
});
