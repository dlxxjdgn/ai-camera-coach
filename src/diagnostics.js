export const cameraControls = {
  zoom: '줌',
  focusMode: '초점 모드',
  focusDistance: '초점 거리',
  exposureMode: '노출 모드',
  exposureCompensation: '노출 보정',
  exposureTime: '노출 시간',
  torch: '손전등',
  whiteBalanceMode: '화이트 밸런스',
};

export function supportedValue(value) {
  if (Array.isArray(value)) return value.map(supportedValue).join(', ') || '노출 안 됨';
  if (typeof value === 'boolean') return value ? '켜기 가능' : '켜기 미노출';
  if (Number.isFinite(value?.min) && Number.isFinite(value?.max)) return `${value.min}–${value.max}`;
  return value == null ? '노출 안 됨' : String(value);
}

export function watchFps(video, onUpdate) {
  const hasFrameCallback = typeof video.requestVideoFrameCallback === 'function';
  const hasPlaybackCounter = typeof video.getVideoPlaybackQuality === 'function';
  if (!hasFrameCallback && !hasPlaybackCounter) {
    onUpdate('측정 미지원');
    return () => {};
  }

  let frameRequest;
  let frames = 0;
  let lastCount;
  let lastTime = performance.now();
  const countFrame = (_, metadata) => {
    frames = metadata.presentedFrames;
    frameRequest = video.requestVideoFrameCallback(countFrame);
  };
  if (hasFrameCallback) frameRequest = video.requestVideoFrameCallback(countFrame);

  const timer = setInterval(() => {
    const quality = hasFrameCallback ? null : video.getVideoPlaybackQuality();
    const count = quality ? quality.totalVideoFrames - quality.droppedVideoFrames : frames;
    const now = performance.now();
    if (lastCount !== undefined && count >= lastCount) {
      const rate = (count - lastCount) * 1000 / (now - lastTime);
      onUpdate(`${rate.toFixed(1)} fps${quality ? ' (추정)' : ''}`);
    }
    lastCount = count;
    lastTime = now;
  }, 1000);

  return () => {
    clearInterval(timer);
    if (hasFrameCallback) video.cancelVideoFrameCallback?.(frameRequest);
  };
}
