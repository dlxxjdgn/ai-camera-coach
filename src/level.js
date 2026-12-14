import { screenRoll } from './shooting-guide.js';

export function createLevel(button, indicator, label) {
  const orientation = window.DeviceOrientationEvent;
  let active = false;
  let generation = 0;
  let roll;
  let timeout;
  const needle = indicator.querySelector('line');

  function render(message, value) {
    indicator.hidden = !Number.isFinite(value);
    indicator.dataset.level = String(Math.abs(value) <= 2);
    if (!indicator.hidden) needle.setAttribute('transform', `rotate(${value} 50 50)`);
    if (label.textContent !== message) label.textContent = message;
  }

  function onOrientation(event) {
    if (!Number.isFinite(event.beta) || !Number.isFinite(event.gamma)) return;
    clearTimeout(timeout);
    roll = screenRoll(event.beta, event.gamma, window.screen.orientation?.angle ?? window.orientation ?? 0);
    render(roll === null ? '휴대폰을 세워야 수평을 표시할 수 있습니다.'
      : Math.abs(roll) <= 2 ? `수평 · ${roll.toFixed(1)}°` : `기울기 ${roll.toFixed(1)}°`, roll);
  }

  function awaitSensor() {
    clearTimeout(timeout);
    roll = null;
    render('기울기 센서를 확인하는 중입니다.');
    timeout = setTimeout(() => stop('기울기 센서 값을 받지 못했습니다.'), 3500);
  }

  function stop(message = '센서를 켜면 좌우 기울기를 표시합니다.') {
    generation++;
    active = false;
    roll = undefined;
    clearTimeout(timeout);
    window.removeEventListener('deviceorientation', onOrientation);
    window.screen.orientation?.removeEventListener?.('change', awaitSensor);
    window.removeEventListener('orientationchange', awaitSensor);
    button.textContent = '수평계 켜기';
    button.setAttribute('aria-pressed', 'false');
    render(message);
  }

  button.addEventListener('click', async () => {
    if (active) { stop('수평계가 꺼져 있습니다.'); return; }
    if (!orientation) { stop('이 브라우저는 기울기 센서를 제공하지 않습니다.'); return; }
    active = true;
    roll = null;
    const request = ++generation;
    button.textContent = '수평계 끄기';
    button.setAttribute('aria-pressed', 'true');
    render('센서 권한을 확인하는 중입니다.');
    try {
      const permission = typeof orientation.requestPermission === 'function' ? await orientation.requestPermission() : 'granted';
      if (request !== generation) return;
      if (permission !== 'granted') { stop('센서 권한이 거부되었습니다. Safari 설정을 확인하세요.'); return; }
      if (document.hidden) { stop(); return; }
      window.addEventListener('deviceorientation', onOrientation);
      if (window.screen.orientation?.addEventListener) window.screen.orientation.addEventListener('change', awaitSensor);
      else window.addEventListener('orientationchange', awaitSensor);
      awaitSensor();
    } catch {
      if (request === generation) stop('센서 권한을 요청할 수 없습니다.');
    }
  });

  return { stop, read: () => roll };
}
