import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readScene, sceneComposition } from '../src/scene.js';
import { clampZoom, cropFrame } from '../src/zoom.js';

function frame(value) {
  const width = 48, height = 36;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const p = (y * width + x) * 4;
    data.set([value(x, y), value(x, y), value(x, y), 255], p);
  }
  return { width, height, data };
}

test('landscape mode scores a coherent horizon and guides it toward a third', () => {
  const level = frame((_, y) => y < 13 ? 210 : 40);
  const centered = frame((_, y) => y < 18 ? 210 : 40);
  assert.equal(sceneComposition(level, 'auto').mode, 'landscape');
  assert(sceneComposition(level, 'auto').result.score > sceneComposition(centered, 'landscape').result.score);
  assert.equal(sceneComposition(frame(() => 120), 'landscape').result, undefined);
});

test('general mode uses local contrast as a framing cue', () => {
  const scene = frame((x, y) => x < 12 && y >= 20 && y < 34 ? 240 : 30);
  assert(readScene(scene).focus.x < 0.3);
  assert.match(sceneComposition(scene, 'subject').result.guidance, /왼쪽/);
  assert.equal(sceneComposition(frame(() => 40), 'subject').result, undefined);
});

test('digital zoom limits scale and preserves the source aspect ratio', () => {
  assert.equal(clampZoom(0.4), 1);
  assert.equal(clampZoom(5), 3);
  assert.deepEqual(cropFrame(640, 480, 2), { x: 160, y: 120, w: 320, h: 240 });
  assert.deepEqual(cropFrame(480, 640, 1), { x: 0, y: 0, w: 480, h: 640 });
});
