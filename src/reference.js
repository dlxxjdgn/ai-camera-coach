import { locateSubject } from './composition.js';
import { openVision } from './vision.js';

export function referenceTarget(subject) {
  const anchor = subject.anchor;
  if (!anchor || ![anchor.x, anchor.y].every(value => value >= 0 && value <= 1)) return null;
  return { anchor, size: subject.scale?.value, fromFace: Boolean(subject.face) };
}

export function matchReference(subject, reference, previous) {
  if (!subject.anchor) return null;
  const raw = subject.anchor;
  const target = reference.anchor;
  const smooth = previous && Math.hypot(raw.x - previous.anchor.x, raw.y - previous.anchor.y) < 0.25;
  const anchor = smooth ? { x: raw.x * 0.45 + previous.anchor.x * 0.55, y: raw.y * 0.45 + previous.anchor.y * 0.55 } : raw;
  const dx = anchor.x - target.x;
  const dy = anchor.y - target.y;
  const comparable = reference.size > 0 && subject.scale?.value > 0 && Boolean(subject.face) === reference.fromFace;
  const zoomScale = comparable ? { value: subject.scale.value, min: reference.size * 0.9, max: reference.size * 1.1 } : null;
  const sizeError = comparable ? Math.abs(Math.log(zoomScale.value / reference.size)) : 0;
  const within = value => Math.min(1, Math.max(0, value));
  const score = Math.round(100 - 40 * within(Math.abs(dx) / 0.32) - 35 * within(Math.abs(dy) / 0.32)
    - (comparable ? 25 * within(sizeError / 0.6) : 15));

  const directions = [];
  if (Math.abs(dx) > 0.045) directions.push(dx < 0 ? '왼쪽' : '오른쪽');
  if (Math.abs(dy) > 0.045) directions.push(dy < 0 ? '위' : '아래');
  let guidance = '참고 사진과 비슷한 구도입니다. 카메라를 유지하세요.';
  if (directions.length) guidance = `카메라를 ${directions.join(' · ')} 방향으로 움직이세요.`;
  else if (!comparable) guidance = reference.fromFace ? '얼굴이 보이도록 맞춰 주세요.' : '양쪽 어깨가 보이도록 맞춰 주세요.';
  else if (zoomScale.value < zoomScale.min) guidance = '피사체에 조금 가까이 가보세요.';
  else if (zoomScale.value > zoomScale.max) guidance = '피사체에서 조금 멀어져 보세요.';
  const aligned = comparable && Math.abs(raw.x - target.x) <= 0.045 && Math.abs(raw.y - target.y) <= 0.045 &&
    zoomScale.value >= zoomScale.min && zoomScale.value <= zoomScale.max;
  return { anchor, target, score, guidance, aligned, zoomScale };
}

export function createReference(input, preview, remove, status, onChange, onBusy) {
  let task;
  let url;
  let target;
  let busy = false;

  function setBusy(value) {
    if (busy === value) return;
    busy = value;
    onBusy(value);
  }

  function clear(message = '인물이 있는 참고 사진을 선택하세요.', keepBusy = false) {
    task?.abort();
    task = undefined;
    if (url) URL.revokeObjectURL(url);
    url = undefined;
    preview.removeAttribute('src');
    preview.hidden = true;
    remove.hidden = true;
    input.value = '';
    status.textContent = message;
    if (target) {
      target = undefined;
      onChange();
    }
    if (!keepBusy) setBusy(false);
  }

  input.addEventListener('change', async () => {
    const file = input.files[0];
    if (!file) return;
    clear('참고 사진을 분석하는 중입니다.', true);
    if ((file.type && !file.type.startsWith('image/')) || file.size > 30 * 1024 * 1024) {
      clear('30 MB 이하의 사진을 선택하세요.');
      return;
    }
    const controller = new AbortController();
    task = controller;
    setBusy(true);
    url = URL.createObjectURL(file);
    remove.hidden = false;
    let vision;
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      if (controller.signal.aborted) return;
      vision = await openVision(controller.signal, 'IMAGE');
      if (controller.signal.aborted) return;
      const frame = vision.read(image);
      target = referenceTarget(locateSubject(frame.detections, frame.pose, frame.width, frame.height));
      if (!target) { clear('참고 사진에서 인물을 찾지 못했습니다. 얼굴이나 상반신이 보이는 사진을 선택하세요.'); return; }
      preview.src = url;
      preview.hidden = false;
      status.textContent = '참고 사진 구도를 적용했습니다. 미리보기의 목표점에 인물을 맞춰 보세요.';
      onChange();
    } catch {
      if (!controller.signal.aborted) clear('참고 사진을 분석할 수 없습니다. JPEG 또는 PNG 사진으로 다시 시도하세요.');
    } finally {
      vision?.close();
      if (task === controller) {
        task = undefined;
        setBusy(false);
      }
    }
  });
  remove.addEventListener('click', () => clear());
  return { clear, read: () => target, isBusy: () => busy };
}
