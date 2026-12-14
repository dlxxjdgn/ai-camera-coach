export const clampZoom = value => Number.isFinite(value) ? Math.min(3, Math.max(1, value)) : 1;

export function cropFrame(width, height, zoom = 1) {
  const factor = clampZoom(zoom);
  const w = width / factor;
  const h = height / factor;
  return { x: (width - w) / 2, y: (height - h) / 2, w, h };
}

export function drawVideoFrame(context, video, width, height, zoom) {
  const { x, y, w, h } = cropFrame(video.videoWidth, video.videoHeight, zoom);
  context.drawImage(video, x, y, w, h, 0, 0, width, height);
}

export function createZoom(video, canvas, view, dial, buttons, label, onChange) {
  const context = canvas.getContext('2d', { alpha: false });
  let active = false, value = 1, frame, pinch;
  const spacing = touches => Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);

  function paint() {
    if (video.readyState >= 2 && video.videoWidth && video.videoHeight) {
      const ratio = Math.min(1, 960 / Math.max(video.videoWidth, video.videoHeight));
      const w = Math.round(video.videoWidth * ratio), h = Math.round(video.videoHeight * ratio);
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      drawVideoFrame(context, video, w, h, value);
    }
    frame = requestAnimationFrame(paint);
  }

  function render() {
    const cropped = active && value > 1;
    canvas.hidden = !cropped;
    view.dataset.zoomReady = String(active);
    dial.disabled = !active;
    dial.value = value;
    label.textContent = `${Number(value.toFixed(2))}×`;
    dial.setAttribute('aria-valuetext', `${Number(value.toFixed(2))}배`);
    buttons.forEach(button => {
      button.disabled = !active;
      button.setAttribute('aria-pressed', String(Math.abs(Number(button.dataset.zoom) - value) < 0.03));
    });
    if (cropped && frame == null) paint();
    if (!cropped && frame != null) {
      cancelAnimationFrame(frame);
      frame = undefined;
      canvas.width = canvas.height = 0;
    }
  }
  function change(next) {
    if (!active) return;
    const applied = Math.round(clampZoom(next) * 100) / 100;
    if (value === applied) return;
    value = applied;
    render();
    onChange();
  }
  dial.addEventListener('input', () => change(Number(dial.value)));
  buttons.forEach(button => button.addEventListener('click', () => change(Number(button.dataset.zoom))));
  view.addEventListener('touchstart', event => {
    if (!active || event.touches.length !== 2) return;
    event.preventDefault();
    pinch = { distance: spacing(event.touches), zoom: value };
  }, { passive: false });
  view.addEventListener('touchmove', event => {
    if (!active || event.touches.length !== 2) { pinch = undefined; return; }
    event.preventDefault();
    if (pinch?.distance > 0) change(pinch.zoom * spacing(event.touches) / pinch.distance);
  }, { passive: false });
  for (const event of ['touchend', 'touchcancel']) view.addEventListener(event, () => { pinch = undefined; });
  for (const event of ['gesturestart', 'gesturechange']) {
    view.addEventListener(event, gesture => { if (active) gesture.preventDefault(); }, { passive: false });
  }

  return {
    setActive(enabled) {
      enabled = Boolean(enabled && context);
      if (active === enabled) return;
      active = enabled;
      if (!active) { value = 1; pinch = undefined; }
      render();
    },
    read: () => value,
  };
}
