import { drawVideoFrame } from './zoom.js';

export function hasImageCapture() {
  return typeof globalThis.ImageCapture === 'function' &&
    typeof globalThis.ImageCapture.prototype.takePhoto === 'function';
}

export function captureVideoFrame(video, zoom = 1) {
  if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
    throw new DOMException('No frame available', 'InvalidStateError');
  }
  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const context = canvas.getContext('2d');
  if (!context) throw new DOMException('Canvas unavailable', 'NotSupportedError');
  drawVideoFrame(context, video, canvas.width, canvas.height, zoom);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      canvas.width = canvas.height = 0;
      if (blob?.size) resolve(blob);
      else reject(new DOMException('Photo encoding failed', 'EncodingError'));
    }, 'image/jpeg', 0.92);
  });
}

export async function takePhoto(video, track, isCurrent) {
  let fallbackReason;
  if (hasImageCapture()) {
    let timer;
    try {
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new DOMException('Photo capture timed out', 'TimeoutError')), 3000);
      });
      const blob = await Promise.race([new globalThis.ImageCapture(track).takePhoto(), timeout]);
      if (!blob?.size) throw new DOMException('Empty photo', 'EncodingError');
      return { blob, method: 'ImageCapture' };
    } catch (error) {
      fallbackReason = error.name || 'Error';
    } finally {
      clearTimeout(timer);
    }
  }
  if (!isCurrent()) throw new DOMException('Camera changed', 'AbortError');
  return { blob: await captureVideoFrame(video), method: 'Canvas', fallbackReason };
}

export function photoFile(blob) {
  const extensions = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/avif': 'avif' };
  const extension = extensions[blob.type] || 'img';
  const time = new Date().toISOString().replace(/[:.]/g, '-');
  return new File([blob], `camera-${time}.${extension}`, { type: blob.type });
}
