import { drawVideoFrame } from './zoom.js';

const assets = new URL('../vendor/mediapipe/', import.meta.url);
const maxInputSide = 480;
let setup = Promise.resolve();

function checkActive(signal) {
  if (signal.aborted) throw new DOMException('Analysis stopped', 'AbortError');
}

export function openVision(signal, mode = 'VIDEO') {
  const pending = setup.then(() => createVision(signal, mode));
  setup = pending.catch(() => {});
  return pending;
}

async function createVision(signal, mode) {
  checkActive(signal);
  const { FilesetResolver, FaceDetector, PoseLandmarker } = await import(new URL('vision_bundle.mjs', assets));
  checkActive(signal);
  const files = await FilesetResolver.forVisionTasks(new URL('wasm', assets).href);
  checkActive(signal);
  const source = document.createElement('canvas');
  const context = source.getContext('2d', { alpha: false });
  if (!context) throw new Error('Canvas 2D unavailable');
  const lightSample = document.createElement('canvas');
  lightSample.width = 48;
  lightSample.height = 36;
  const sampleContext = lightSample.getContext('2d', { alpha: false, willReadFrequently: true });
  const options = (file) => ({
    baseOptions: { modelAssetPath: new URL(file, assets).href, delegate: 'CPU' },
    runningMode: mode,
  });

  let detector;
  let landmarker;
  function close() {
    try {
      landmarker?.close();
    } finally {
      detector?.close();
      source.width = source.height = 0;
      lightSample.width = lightSample.height = 0;
    }
  }

  try {
    detector = await FaceDetector.createFromOptions(files, {
      ...options('blaze_face_short_range.tflite'), minDetectionConfidence: 0.55,
    });
    checkActive(signal);
    landmarker = await PoseLandmarker.createFromOptions(files, {
      ...options('pose_landmarker_lite.task'), numPoses: 1, outputSegmentationMasks: false,
    });
    checkActive(signal);
  } catch (error) {
    close();
    throw error;
  }

  return {
    close,
    read(input, timestamp, zoom = 1, detectPeople = true) {
      const video = mode === 'VIDEO';
      const inputWidth = video ? input.videoWidth : input.naturalWidth;
      const inputHeight = video ? input.videoHeight : input.naturalHeight;
      const ratio = Math.min(1, maxInputSide / Math.max(inputWidth, inputHeight));
      const width = Math.max(1, Math.round(inputWidth * ratio));
      const height = Math.max(1, Math.round(inputHeight * ratio));
      if (source.width !== width) source.width = width;
      if (source.height !== height) source.height = height;
      if (video) drawVideoFrame(context, input, width, height, zoom);
      else context.drawImage(input, 0, 0, width, height);
      if (video) sampleContext?.drawImage(source, 0, 0, lightSample.width, lightSample.height);
      return {
        detections: detectPeople ? (video ? detector.detectForVideo(source, timestamp) : detector.detect(source)).detections : [],
        pose: detectPeople ? (video ? landmarker.detectForVideo(source, timestamp) : landmarker.detect(source)).landmarks[0] : undefined,
        pixels: video ? sampleContext?.getImageData(0, 0, lightSample.width, lightSample.height) : undefined,
        width, height,
      };
    },
  };
}
