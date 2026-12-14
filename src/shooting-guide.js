const radians = Math.PI / 180;

export function screenRoll(beta, gamma, screenAngle) {
  if (![beta, gamma, screenAngle].every(Number.isFinite)) return null;
  // Project world up onto the display plane, then rotate into screen coordinates.
  const x = -Math.cos(beta * radians) * Math.sin(gamma * radians);
  const y = Math.sin(beta * radians);
  if (Math.hypot(x, y) < 0.22) return null;
  const angle = screenAngle * radians;
  const roll = Math.atan2(x * Math.cos(angle) + y * Math.sin(angle), y * Math.cos(angle) - x * Math.sin(angle)) / radians;
  return ((roll + 270) % 180) - 90;
}

export function subjectRegion(subject) {
  if (subject?.face) return subject.face;
  if (!subject?.anchor) return { x: 0.28, y: 0.2, w: 0.44, h: 0.6 };
  const span = subject.scale?.value || 0.25;
  const width = Math.min(0.55, Math.max(0.18, span));
  return { x: subject.anchor.x - width / 2, y: subject.anchor.y - 0.09, w: width, h: 0.26 };
}

export function analyzeLight({ data, width, height }, region) {
  let sum = 0, subjectCount = 0, bright = 0, background = 0, backgroundCount = 0;
  for (let y = 0; y < height; y++) {
    const row = (y + 0.5) / height;
    for (let x = 0; x < width; x++) {
      const column = (x + 0.5) / width;
      const offset = (y * width + x) * 4;
      const light = 0.2126 * data[offset] + 0.7152 * data[offset + 1] + 0.0722 * data[offset + 2];
      if (column >= region.x && column <= region.x + region.w && row >= region.y && row <= region.y + region.h) {
        sum += light;
        subjectCount++;
        if (light >= 245) bright++;
      } else {
        background += light;
        backgroundCount++;
      }
    }
  }
  if (!subjectCount) return { kind: 'unknown', text: '빛을 측정할 수 있는 화면을 기다리는 중입니다.' };
  const mean = sum / subjectCount;
  if (mean < 140 && backgroundCount && background / backgroundCount - mean > 45) {
    return { kind: 'backlit', text: '역광입니다. 빛이 인물 앞쪽에서 오도록 방향을 바꿔보세요.' };
  }
  if (mean < 75) return { kind: 'dark', text: '어둡습니다. 빛이 들어오는 쪽으로 이동해 보세요.' };
  if (mean > 215 || bright / subjectCount > 0.24) {
    return { kind: 'bright', text: '밝은 부분이 날아갈 수 있습니다. 부드러운 빛을 찾아보세요.' };
  }
  return { kind: 'good', text: '조명이 적당합니다.' };
}

export function recommendAngle(result, roll) {
  if (Number.isFinite(roll) && Math.abs(roll) > 3) return '먼저 휴대폰을 돌려 수평을 맞춰보세요.';
  if (!result) return '인물의 얼굴이나 상반신을 화면에 넣어보세요.';
  const offset = result.anchor.y - result.target.y;
  if (offset < -0.065) return '렌즈를 인물 눈높이 가까이 두고 살짝 위로 향해보세요.';
  if (offset > 0.065) return '렌즈를 인물 눈높이 가까이 두고 살짝 아래로 향해보세요.';
  return '인물의 눈높이에서 렌즈를 정면으로 유지해 보세요.';
}

export function recommendZoom(scale, current, capability) {
  if (!scale) return '얼굴이나 양쪽 어깨가 보이면 배율을 추천합니다.';
  const available = Number.isFinite(current) && current > 0 && Number.isFinite(capability?.min) &&
    Number.isFinite(capability?.max) && capability.max > capability.min;
  if (scale.value >= scale.min && scale.value <= scale.max) {
    return available ? `현재 ${current.toFixed(1)}배를 유지하세요.` : '현재 배율을 유지하세요.';
  }
  if (!(scale.value > 0)) return '피사체가 조금 더 잘 보이도록 위치를 맞춰보세요.';
  const grow = scale.value < scale.min;
  const ratio = Math.min(2, Math.max(0.5, (grow ? scale.min * 1.15 : scale.max * 0.9) / scale.value));
  const movement = grow ? '피사체에 조금 가까이 가보세요.' : '피사체에서 조금 멀어져 보세요.';
  if (!available) return `현재 화면의 약 ${ratio.toFixed(1)}배 크기가 적당합니다. ${movement}`;
  const step = capability.step > 0 ? capability.step : 0.1;
  const stepped = capability.min + step * Math.round((current * ratio - capability.min) / step);
  const target = Math.min(capability.max, Math.max(capability.min, stepped));
  const stillLimited = grow ? scale.value * target / current < scale.min : scale.value * target / current > scale.max;
  return `추천 ${target.toFixed(1)}배.${stillLimited ? ' ' + movement : ''}`;
}

export function recommendPose(shoulders, width, height) {
  if (!shoulders) return '양쪽 어깨가 보이도록 상반신을 화면에 넣어보세요.';
  const [left, right] = shoulders;
  const dx = Math.abs(left.x - right.x) * width;
  const dy = Math.abs(left.y - right.y) * height;
  if (dx < 0.12 * Math.min(width, height)) return '몸을 카메라 쪽으로 조금 돌려 양쪽 어깨를 보여 주세요.';
  if (dy > dx * 0.22) return '어깨에 힘을 빼고 양쪽 높이를 비슷하게 맞춰보세요.';
  return '어깨에 힘을 빼고 턱을 살짝 앞으로 내밀어 보세요.';
}
