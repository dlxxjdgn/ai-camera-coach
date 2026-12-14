import { evaluateComposition, locateSubject } from './composition.js';
import { openVision } from './vision.js';
import { matchReference } from './reference.js';
import { sceneComposition } from './scene.js';

const minInterval = 165;

function drawOverlay(overlay, video, subject, result) {
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  const width = overlay.clientWidth;
  const height = overlay.clientHeight;
  if (!width || !height || !video.videoWidth || !video.videoHeight) return;
  const pixelWidth = Math.round(width * pixelRatio);
  const pixelHeight = Math.round(height * pixelRatio);
  if (overlay.width !== pixelWidth) overlay.width = pixelWidth;
  if (overlay.height !== pixelHeight) overlay.height = pixelHeight;
  const context = overlay.getContext('2d');
  if (!context) return;
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.clearRect(0, 0, width, height);

  // The preview uses object-fit: contain. Keep guides inside the source image.
  const fit = Math.min(width / video.videoWidth, height / video.videoHeight);
  const frameWidth = video.videoWidth * fit;
  const frameHeight = video.videoHeight * fit;
  const x = (value) => (width - frameWidth) / 2 + frameWidth * value;
  const y = (value) => (height - frameHeight) / 2 + frameHeight * value;
  context.save();
  context.beginPath();
  context.rect(x(0), y(0), frameWidth, frameHeight);
  context.clip();
  context.beginPath();
  for (const fraction of [1 / 3, 2 / 3]) {
    context.moveTo(x(fraction), y(0));
    context.lineTo(x(fraction), y(1));
    context.moveTo(x(0), y(fraction));
    context.lineTo(x(1), y(fraction));
  }
  context.lineWidth = 2;
  context.strokeStyle = '#111418a6';
  context.stroke();
  context.lineWidth = 1;
  context.strokeStyle = '#ffffff9c';
  context.stroke();

  if (result) {
    context.lineWidth = 2;
    context.strokeStyle = '#c2f1a4';
    context.shadowColor = '#101714';
    context.shadowBlur = 4;
    if (Number.isFinite(result.line)) {
      context.beginPath();
      context.moveTo(x(0), y(result.line));
      context.lineTo(x(1), y(result.line));
      context.stroke();
    } else if (result.focus) {
      context.beginPath();
      context.arc(x(result.focus.x), y(result.focus.y), 3, 0, 2 * Math.PI);
      context.stroke();
    } else if (subject?.face) {
      const face = subject.face;
      context.strokeRect(x(face.x), y(face.y), frameWidth * face.w, frameHeight * face.h);
    } else if (subject?.shoulders) {
      const [a, b] = subject.shoulders;
      context.beginPath();
      context.moveTo(x(a.x), y(a.y));
      context.lineTo(x(b.x), y(b.y));
      context.stroke();
    }
    context.beginPath();
    context.arc(x(result.target.x), y(result.target.y), 7, 0, 2 * Math.PI);
    context.stroke();
  }
  context.restore();
}

const displayText = (node, value) => { if (node.textContent !== value) node.textContent = value; };

export function createCoach(video, overlay, score, guide, detections, onFrame, readReference, readMode, readZoom) {
  let session;
  let pendingSetup = Promise.resolve();

  function render(message, subject, result, showGrid = Boolean(subject)) {
    displayText(guide, message);
    displayText(score, result ? String(result.score) : '—');
    detections.hidden = !subject;
    if (subject) displayText(detections, `자세 ${subject.people}명 · 얼굴 ${subject.faces}개`);
    overlay.hidden = !showGrid;
    if (showGrid) drawOverlay(overlay, video, subject, result);
  }

  function stop(message = '카메라 시작 후 분석합니다.') {
    const previous = session;
    session = undefined;
    if (previous) {
      previous.controller.abort();
      cancelAnimationFrame(previous.frame);
      try {
        previous.vision?.close();
      } catch (error) {
        console.warn('MediaPipe analysis teardown failed', error);
      }
    }
    overlay.width = overlay.height = 0;
    render(message);
    onFrame(null);
  }

  function start() {
    stop('인물·얼굴 분석 모델을 불러오는 중입니다.');
    const current = { controller: new AbortController() };
    session = current;
    const { signal } = current.controller;
    let previousResult;
    let previousVideoTime = -1;
    let previousSize = '';
    let previousReference;
    let nextAnalysis = 0;
    let lastFrame = performance.now();
    let waitingForFrame = false;

    function fail(error) {
      if (signal.aborted) return;
      console.warn('MediaPipe analysis failed', error);
      stop('분석에 실패했습니다. 구도 분석을 껐다 켜서 다시 시도하세요.');
    }

    function tick(now) {
      if (signal.aborted) return;
      try {
        const changed = video.currentTime !== previousVideoTime;
        if (now >= nextAnalysis && changed && video.readyState >= 2 && video.videoWidth && !video.paused) {
          previousVideoTime = video.currentTime;
          const began = performance.now();
          const reference = readReference();
          const requested = reference ? 'portrait' : readMode();
          const zoom = readZoom();
          const detectsPeople = requested === 'portrait' || requested === 'auto';
          const { detections: faces, pose, pixels, width, height } = current.vision.read(video, began, zoom, detectsPeople);
          const subject = locateSubject(faces, pose, width, height);
          const size = `${width}×${height}×${zoom}`;
          const previous = previousSize === size && previousReference === reference && previousResult?.anchor ? previousResult : null;
          const portrait = requested === 'portrait' || (requested === 'auto' && Boolean(subject.anchor));
          const scene = !portrait && pixels ? sceneComposition(pixels, requested) : null;
          const result = scene ? scene.result : reference ? matchReference(subject, reference, previous) : evaluateComposition(subject, previous);
          render(result?.guidance || scene?.message || '인물이 화면에 들어오도록 카메라를 맞춰 주세요.', scene ? null : subject, result, true);
          onFrame({ subject, result, reference, mode: scene?.mode || 'portrait', pixels, width, height }, now);
          previousResult = result;
          previousSize = size;
          previousReference = reference;
          nextAnalysis = now + Math.max(minInterval, (performance.now() - began) * 4);
          lastFrame = now;
          waitingForFrame = false;
        } else if (!waitingForFrame && now > Math.max(lastFrame + 750, nextAnalysis + 250)) {
          waitingForFrame = true;
          previousResult = null;
          render('새 카메라 프레임을 기다리는 중입니다.');
          onFrame(null);
        }
        current.frame = requestAnimationFrame(tick);
      } catch (error) {
        fail(error);
      }
    }

    // Serialize WASM initialization when a camera is changed during loading.
    pendingSetup = pendingSetup.then(async () => {
      if (signal.aborted) return;
      current.vision = await openVision(signal);
      if (signal.aborted) {
        current.vision.close();
        return;
      }
      lastFrame = performance.now();
      render('인물과 얼굴을 찾는 중입니다.');
      current.frame = requestAnimationFrame(tick);
    }).catch(fail);
  }

  return { start, stop };
}
