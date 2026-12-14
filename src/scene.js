const clamp = value => Math.max(0, Math.min(1, value));
const thirds = [1 / 3, 2 / 3];
const nearest = (value, choices) => choices.reduce((a, b) => Math.abs(value - a) <= Math.abs(value - b) ? a : b);

export function readScene({ width, height, data }) {
  const luminance = new Float32Array(width * height);
  for (let index = 0; index < luminance.length; index++) {
    const p = index * 4;
    luminance[index] = data[p] * 0.2126 + data[p + 1] * 0.7152 + data[p + 2] * 0.0722;
  }
  let best = 0, horizon, total = 0, weightedX = 0, weightedY = 0;
  for (let y = 1; y < height - 1; y++) {
    let rowContrast = 0, agreeing = 0, sign = 0;
    for (let x = 1; x < width - 1; x++) {
      const center = y * width + x;
      const vertical = luminance[center + width] - luminance[center - width];
      const horizontal = luminance[center + 1] - luminance[center - 1];
      if (Math.abs(vertical) >= 18 && Math.abs(vertical) > Math.abs(horizontal) * 1.6) {
        rowContrast += Math.abs(vertical);
        agreeing++;
        sign += Math.sign(vertical);
      }
      // Local contrast is an attention cue, not object recognition.
      const weight = Math.max(0, Math.abs(horizontal) - 12) + Math.max(0, Math.abs(vertical) - 12) * 0.35;
      total += weight;
      weightedX += (x + 0.5) * weight;
      weightedY += (y + 0.5) * weight;
    }
    if (y < height * 0.17 || y > height * 0.83 || agreeing < width * 0.63 || Math.abs(sign) < agreeing * 0.65) continue;
    if (rowContrast > best) { best = rowContrast; horizon = y / height; }
  }
  const focus = total > width * height * 1.2 ? { x: weightedX / total / width, y: weightedY / total / height } : null;
  return { horizon, focus };
}

export function sceneComposition(pixels, requested) {
  const { horizon, focus } = readScene(pixels);
  const mode = requested === 'auto' ? (horizon === undefined ? 'subject' : 'landscape') : requested;
  if (mode === 'landscape') {
    if (horizon === undefined) return { mode, message: '수평 경계가 잘 보이도록 맞춰 주세요. 격자로 하늘과 지면의 비율을 확인할 수 있습니다.' };
    const y = nearest(horizon, thirds);
    const difference = horizon - y;
    return { mode, result: {
      target: { x: 0.5, y }, line: horizon, score: Math.round(100 - 100 * clamp(Math.abs(difference) / 0.2)),
      guidance: Math.abs(difference) < 0.04 ? '수평 경계가 3분할선에 가깝습니다. 구도를 유지하세요.'
        : `렌즈를 살짝 ${difference < 0 ? '위' : '아래'}로 향해 수평 경계를 3분할선에 맞춰 보세요.`,
    } };
  }
  if (!focus) return { mode, message: '뚜렷한 피사체를 화면에 놓고 배경을 정리해 보세요.' };
  const target = { x: nearest(focus.x, [1 / 3, 0.5, 2 / 3]), y: nearest(focus.y, [1 / 3, 0.5, 2 / 3]) };
  const dx = focus.x - target.x, dy = focus.y - target.y;
  const moves = [];
  if (Math.abs(dx) > 0.06) moves.push(dx < 0 ? '왼쪽' : '오른쪽');
  if (Math.abs(dy) > 0.06) moves.push(dy < 0 ? '위' : '아래');
  return { mode, result: {
    target, focus, score: Math.round(100 - 100 * clamp(Math.hypot(dx, dy) / 0.4)),
    guidance: moves.length ? `카메라를 ${moves.join(' · ')} 방향으로 움직여 강조점을 맞춰 보세요.`
      : '강조점 주변에 여백을 두고 배경이 복잡하지 않은지 확인하세요.',
  } };
}
