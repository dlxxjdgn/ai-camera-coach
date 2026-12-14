const targetColumns = [1 / 3, 0.5, 2 / 3];
const targetHeight = 0.35;
const tolerance = 0.065;

const within = (value) => Math.min(1, Math.max(0, value));
const midpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

function landmark(pose, index) {
  const point = pose?.[index];
  return Number.isFinite(point?.x) && Number.isFinite(point?.y) &&
    (point.visibility == null || point.visibility >= 0.45) ? point : null;
}

function faceBox(detection, width, height) {
  const box = detection.boundingBox;
  if (!box || ![box.originX, box.originY, box.width, box.height].every(Number.isFinite) ||
      box.width <= 0 || box.height <= 0) return null;
  return { x: box.originX / width, y: box.originY / height, w: box.width / width, h: box.height / height };
}

const faceAnchor = (face) => ({ x: face.x + 0.5 * face.w, y: face.y + 0.42 * face.h });
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function locateSubject(detections, pose, width, height) {
  const faces = detections.map((detection) => faceBox(detection, width, height)).filter(Boolean);
  const nose = landmark(pose, 0);
  const leftShoulder = landmark(pose, 11);
  const rightShoulder = landmark(pose, 12);
  const shoulders = leftShoulder && rightShoulder ? [leftShoulder, rightShoulder] : null;
  const shoulderCenter = shoulders && midpoint(...shoulders);
  const shoulderSpan = shoulders && Math.abs(leftShoulder.x - rightShoulder.x);
  const head = nose || (shoulderCenter && { x: shoulderCenter.x, y: shoulderCenter.y - 0.12 });
  let face = null;

  if (head) {
    // Associate a face with the tracked pose before giving it priority for framing.
    let closest = 0.18;
    for (const candidate of faces) {
      const offset = distance(head, faceAnchor(candidate));
      if (offset < closest) {
        closest = offset;
        face = candidate;
      }
    }
  } else {
    for (const candidate of faces) {
      if (!face || candidate.w * candidate.h > face.w * face.h) face = candidate;
    }
  }

  const anchor = face ? faceAnchor(face) : head;
  const extent = face ? { left: face.x, top: face.y, right: face.x + face.w, bottom: face.y + face.h }
    : shoulders && {
      left: Math.min(anchor.x, leftShoulder.x, rightShoulder.x),
      top: Math.min(anchor.y, leftShoulder.y, rightShoulder.y),
      right: Math.max(anchor.x, leftShoulder.x, rightShoulder.x),
      bottom: Math.max(anchor.y, leftShoulder.y, rightShoulder.y),
    };
  const scale = face ? { value: face.h, min: 0.13, max: 0.47 }
    : shoulderSpan && { value: shoulderSpan, min: 0.17, max: 0.62 };
  return { anchor, face, shoulders, extent, scale, people: pose?.length ? 1 : 0, faces: faces.length };
}

function nearestColumn(x, previous) {
  const nearest = targetColumns.reduce((best, next) => Math.abs(x - next) < Math.abs(x - best) ? next : best);
  return previous != null && Math.abs(x - previous) < Math.abs(x - nearest) + 0.035 ? previous : nearest;
}

export function evaluateComposition(subject, previous) {
  if (!subject.anchor) return null;
  const raw = subject.anchor;
  const stable = previous && distance(previous.anchor, raw) < 0.24;
  const anchor = stable ? { x: previous.anchor.x * 0.58 + raw.x * 0.42, y: previous.anchor.y * 0.58 + raw.y * 0.42 } : raw;
  const target = { x: nearestColumn(anchor.x, stable ? previous.target.x : undefined), y: targetHeight };
  const dx = anchor.x - target.x;
  const dy = anchor.y - target.y;
  const { scale, extent } = subject;
  const margin = extent ? Math.min(extent.left, 1 - extent.right, extent.top, 1 - extent.bottom) : 0.065;
  const scaleError = scale ? Math.max(0, scale.min - scale.value, scale.value - scale.max) : 0;
  const score = Math.round(100 - 40 * within(Math.abs(dx) / 0.28) - 35 * within(Math.abs(dy) / 0.30)
    - 15 * within(scaleError / 0.22) - 10 * within((0.065 - margin) / 0.12));

  const moves = [];
  if (dx < -tolerance) moves.push('왼쪽');
  if (dx > tolerance) moves.push('오른쪽');
  if (dy < -tolerance) moves.push('위');
  if (dy > tolerance) moves.push('아래');
  let guidance = '구도를 유지하세요.';
  if (moves.length) guidance = `카메라를 ${moves.join(' · ')} 방향으로 움직이세요.`;
  else if (scale && scale.value < scale.min) guidance = '카메라를 피사체에 조금 가까이 옮기세요.';
  else if ((scale && scale.value > scale.max) || margin < 0.03) guidance = '카메라를 피사체에서 조금 멀리 옮기세요.';
  const aligned = Boolean(extent && scale && scaleError === 0 && margin >= 0.03 &&
    Math.abs(raw.x - target.x) <= tolerance && Math.abs(raw.y - target.y) <= tolerance);
  return { anchor, target, score, guidance, aligned };
}
