const holdTime = 1200;
const maxGap = 950;

export function trackShot(previous, sample, now) {
  if (!sample?.aligned || sample.score < 88 || sample.light !== 'good' || sample.roll === null ||
      !(sample.scale > 0) || (Number.isFinite(sample.roll) && Math.abs(sample.roll) > 3)) return null;
  const { x, y } = sample.anchor;
  const scale = sample.scale;
  // Compare with the first frame so steady drift cannot complete the hold.
  const settled = previous && now - previous.last <= maxGap && Math.hypot(x - previous.x, y - previous.y) <= 0.045 &&
    Math.abs(scale / previous.scale - 1) <= 0.16;
  if (!settled) return { x, y, scale, first: now, last: now, samples: 1, progress: 0, ready: false };
  const samples = previous.samples + 1;
  const progress = Math.min(1, (now - previous.first) / holdTime);
  return { ...previous, last: now, samples, progress, ready: samples >= 3 && progress === 1 };
}

export function createAutoCapture(button, label, progress, capture) {
  let armed = false;
  let hold;

  function show(message) {
    if (label.textContent !== message) label.textContent = message;
    progress.hidden = !hold;
    progress.value = hold?.progress || 0;
  }

  function cancel(message = '자동 촬영이 꺼져 있습니다.') {
    armed = false;
    hold = null;
    button.textContent = '자동 촬영 켜기';
    button.setAttribute('aria-pressed', 'false');
    show(message);
  }

  button.addEventListener('click', () => {
    if (button.disabled) return;
    if (armed) { cancel('자동 촬영을 취소했습니다.'); return; }
    armed = true;
    button.textContent = '자동 촬영 취소';
    button.setAttribute('aria-pressed', 'true');
    show('좋은 구도와 조명을 기다리는 중입니다.');
  });

  return {
    cancel,
    observe(sample, now) {
      if (!armed) return;
      hold = trackShot(hold, sample, now);
      if (hold?.ready) {
        cancel('자동 촬영 중입니다.');
        void capture();
      } else {
        show(hold ? '카메라와 인물 위치를 잠시 유지하세요.' : '좋은 구도와 조명을 기다리는 중입니다.');
      }
    },
  };
}
