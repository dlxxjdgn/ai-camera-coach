import { errorMessage, openCamera, releaseStream, requestResolution } from './camera.js';
import { cameraControls, supportedValue, watchFps } from './diagnostics.js';
import { captureVideoFrame, hasImageCapture, photoFile, takePhoto } from './photo.js';
import { createCoach } from './coach.js';
import { createAutoCapture } from './auto-capture.js';
import { createLevel } from './level.js';
import { createReference } from './reference.js';
import { createVoice } from './voice.js';
import { registerOffline } from './offline.js';
import { createZoom } from './zoom.js';
import { analyzeLight, recommendAngle, recommendPose, recommendZoom, subjectRegion } from './shooting-guide.js';

const byId = (id) => document.getElementById(id);
const video = byId('preview');
const coachToggle = byId('coach-toggle');
const levelToggle = byId('level-toggle');
const autoToggle = byId('auto-toggle');
const level = createLevel(levelToggle, byId('level-indicator'), byId('level-label'));
const auto = createAutoCapture(autoToggle, byId('auto-label'), byId('auto-progress'), () => capture(true));
const zoom = createZoom(video, byId('zoom-preview'), video.parentElement, byId('zoom-dial'),
  [...document.querySelectorAll('[data-zoom]')], byId('zoom-value'), () => auto.cancel());
const modePicker = byId('scene-mode');
const readMode = () => modePicker.querySelector('input:checked').value;
const voiceToggle = byId('voice-toggle');
const voice = createVoice(voiceToggle, byId('voice-label'));
const reference = createReference(byId('reference-file'), byId('reference-preview'), byId('reference-remove'), byId('reference-status'), () => {
  auto.cancel();
  byId('score-mode').textContent = reference.read() ? '참고 사진 유사도' : '구도 점수';
  byId('coach-score').textContent = '—';
}, (busy) => {
  if (previewing && busy) coach.stop('참고 사진을 분석한 뒤 코칭을 재개합니다.');
  if (previewing && !busy && coachingEnabled) coach.start();
});
const coach = createCoach(video, byId('composition-overlay'), byId('coach-score'), byId('coach-guide'), byId('coach-detections'), updateShootingGuides, reference.read, readMode, zoom.read);
const guideFields = ['angle-tip', 'zoom-tip', 'pose-tip', 'light-tip'].map(byId);
let coachingEnabled = true;
let analysisReady = false;
let currentMode;
let trackZoom;
let zoomRange;
const media = navigator.mediaDevices;
const canStart = window.isSecureContext && typeof media?.getUserMedia === 'function' &&
  'srcObject' in video;
const canList = window.isSecureContext && typeof media?.enumerateDevices === 'function';
const directions = { environment: '후면', user: '전면', left: '왼쪽', right: '오른쪽' };
let requestedFacing = 'environment';
let requestedDevice = '';
let reportedFacing;
let session;
let stream;
let opening = false;
let previewing = false;
let capturing = false;
let changingResolution = false;
let stopFps;
let listRevision = 0;
let photoUrl;
let lastFile;

function setMessage(message, error = '') {
  byId('status').textContent = message;
  byId('error').textContent = error;
  byId('error').hidden = !error;
}

function renderState() {
  const state = byId('camera-state');
  state.dataset.state = previewing ? 'live' : 'idle';
  state.textContent = previewing ? '실시간' : opening ? '요청 처리 중' : '카메라 꺼짐';
  byId('preview-placeholder').hidden = previewing;
  byId('preview-hint').textContent = opening && session
    ? '권한을 확인하고 카메라를 여는 중입니다.' : '카메라를 시작하면 영상이 표시됩니다.';
  byId('start').disabled = !canStart || opening || Boolean(session);
  byId('stop').disabled = !session;
  byId('start').hidden = Boolean(session);
  byId('stop').hidden = !session;
  const devicePicker = byId('device');
  const hasSelectableDevice = Array.from(devicePicker.options).some((option) => option.value && !option.disabled);
  devicePicker.disabled = !canStart || opening || !hasSelectableDevice;
  byId('flip').disabled = !canStart || opening || !previewing;
  byId('flip').textContent = `${directions[nextFacing()]}으로 전환`;
  const canTestResolution = previewing && typeof stream?.getVideoTracks()[0]?.applyConstraints === 'function';
  byId('preset').disabled = !canTestResolution || changingResolution || capturing;
  byId('apply-resolution').disabled = byId('preset').disabled;
  byId('capture').disabled = !previewing || capturing || changingResolution || video.readyState < 2 || !video.videoWidth;
  levelToggle.disabled = !previewing;
  autoToggle.disabled = byId('capture').disabled || !analysisReady || currentMode !== 'portrait';
  autoToggle.title = currentMode && currentMode !== 'portrait' ? '자동 촬영은 인물 구도에서 사용할 수 있습니다.' : '';
  voiceToggle.disabled = !previewing || !coachingEnabled;
  zoom.setActive(previewing);
}

function updateShootingGuides(frame, now) {
  if (analysisReady !== Boolean(frame) || currentMode !== frame?.mode) {
    analysisReady = Boolean(frame);
    currentMode = frame?.mode;
    auto.cancel(currentMode && currentMode !== 'portrait' ? '자동 촬영은 인물 구도에서 사용할 수 있습니다.' : undefined);
    renderState();
  }
  if (!frame) {
    guideFields.forEach((field) => { field.textContent = '—'; });
    auto.cancel();
    return;
  }
  const { result, subject, reference: target, mode, pixels, width, height } = frame;
  const roll = level.read();
  const portrait = mode === 'portrait';
  const title = target ? '참고 사진 유사도' : { portrait: '인물 구도', landscape: '풍경 구도', subject: '일반 구도' }[mode];
  if (byId('score-mode').textContent !== title) byId('score-mode').textContent = title;
  const light = pixels ? analyzeLight(pixels, subjectRegion(portrait ? subject : null)) : { kind: 'unknown', text: '조명 정보를 읽을 수 없습니다.' };
  const poseTip = Number.isFinite(roll) && Math.abs(roll) > 3 ? '수평을 맞춘 뒤 자세를 확인하세요.'
    : recommendPose(subject.shoulders, width, height);
  const zoomScale = target ? result?.zoomScale : subject.scale;
  const tips = portrait ? [recommendAngle(result, roll), recommendZoom(zoomScale, trackZoom, zoomRange), poseTip, light.text]
    : [Number.isFinite(roll) && Math.abs(roll) > 3 ? '기기를 돌려 수평을 맞춰 보세요.'
      : mode === 'landscape' ? '수평계와 격자로 화면의 기울기를 확인하세요.' : '피사체와 배경이 겹치면 촬영 위치를 바꿔 보세요.',
    mode === 'landscape' ? '넓은 풍경은 1배에서 시작해 보세요.' : '배경이 복잡하면 조금 가까이 가보세요.', '—', light.text];
  guideFields[2].parentElement.hidden = !portrait;
  guideFields.forEach((field, index) => { if (field.textContent !== tips[index]) field.textContent = tips[index]; });
  if (!document.hidden) voice.guide(result?.guidance, now);
  if (!autoToggle.disabled && !document.hidden) {
    auto.observe(result && { ...result, anchor: subject.anchor, scale: subject.scale?.value, light: light.kind, roll }, now);
  }
}

function nextFacing() {
  return (reportedFacing || requestedFacing) === 'user' ? 'environment' : 'user';
}

function renderRows(list, rows) {
  list.replaceChildren(...rows.map(([label, value]) => {
    const row = document.createElement('div');
    const term = document.createElement('dt');
    const description = document.createElement('dd');
    term.textContent = label;
    description.textContent = value;
    row.append(term, description);
    return row;
  }));
}

function renderCompatibility() {
  const flag = (supported) => supported ? '지원' : '미지원';
  renderRows(byId('compatibility'), [
    ['보안 연결', window.isSecureContext ? '사용 가능' : 'HTTPS 필요'],
    ['카메라 접근 API', flag(typeof media?.getUserMedia === 'function')],
    ['기기 목록 API', flag(canList)],
    ['인라인 재생 속성', flag('playsInline' in video)],
    ['ImageCapture.takePhoto', flag(hasImageCapture())],
    ['Canvas 사진 인코딩', flag(typeof HTMLCanvasElement.prototype.toBlob === 'function')],
    ['영상 프레임 콜백', flag(typeof video.requestVideoFrameCallback === 'function')],
    ['영상 프레임 카운터', flag(typeof video.getVideoPlaybackQuality === 'function')],
    ['트랙 기능 조회 API', flag(typeof globalThis.MediaStreamTrack?.prototype.getCapabilities === 'function')],
    ['트랙 해상도 요청 API', flag(typeof globalThis.MediaStreamTrack?.prototype.applyConstraints === 'function')],
  ]);
}

function renderTrack(track) {
  const settings = track?.getSettings?.() || {};
  let capabilities;
  let capabilityMessage = track ? '조회 API 미지원' : '카메라 시작 후 확인';
  try {
    if (typeof track?.getCapabilities === 'function') capabilities = track.getCapabilities();
    if (capabilities) capabilityMessage = '브라우저에 노출 안 됨';
  } catch (error) {
    capabilityMessage = `조회 실패 (${error.name})`;
  }

  reportedFacing = settings.facingMode;
  trackZoom = settings.zoom;
  zoomRange = capabilities?.zoom;
  byId('facing').textContent = track ? directions[reportedFacing] || '브라우저에 노출 안 됨' : '—';
  byId('track-settings').textContent = track
    ? `${settings.width && settings.height ? `${settings.width} × ${settings.height}` : '해상도 미노출'} · ${settings.frameRate ? `${settings.frameRate.toFixed(1)} fps` : 'FPS 미노출'}`
    : '—';
  const ranges = [capabilities?.width, capabilities?.height].map(supportedValue);
  byId('resolution-range').textContent = capabilities?.width || capabilities?.height
    ? `가로 ${ranges[0]} · 세로 ${ranges[1]} px` : capabilityMessage;
  renderRows(byId('controls'), Object.entries(cameraControls).map(([key, label]) => [
    label, capabilities?.[key] != null ? supportedValue(capabilities[key]) : capabilityMessage,
  ]));
}

function renderPreviewSize() {
  byId('resolution').textContent = previewing && video.videoWidth && video.videoHeight
    ? `${video.videoWidth} × ${video.videoHeight} px` : '—';
  video.parentElement.dataset.orientation = previewing && video.videoHeight > video.videoWidth ? 'portrait' : 'landscape';
  renderState();
}

async function listCameras() {
  if (!canList || document.hidden) return;
  const revision = ++listRevision;
  try {
    const devices = (await media.enumerateDevices()).filter((device) => device.kind === 'videoinput');
    if (revision !== listRevision) return;
    const picker = byId('device');
    picker.replaceChildren(new Option('방향으로 선택', ''));
    for (const [index, device] of devices.entries()) {
      const option = new Option(device.label || `카메라 ${index + 1}`, device.deviceId);
      option.disabled = !device.deviceId;
      picker.add(option);
    }
    if (!devices.some((device) => requestedDevice && device.deviceId === requestedDevice)) requestedDevice = '';
    picker.value = requestedDevice;
    byId('device-note').textContent = `목록에 표시된 카메라 ${devices.length}개 · 권한과 브라우저에 따라 목록과 이름이 달라집니다.`;
    renderState();
  } catch (error) {
    if (revision === listRevision) byId('device-note').textContent = `카메라 목록을 가져오지 못했습니다. (${error.name})`;
  }
}

function stopCamera(message, error = '') {
  session?.abort();
  session = undefined;
  previewing = capturing = changingResolution = false;
  stopFps?.();
  stopFps = undefined;
  releaseStream(stream);
  stream = undefined;
  video.pause();
  video.srcObject = null;
  voice.stop();
  level.stop();
  coach.stop(coachingEnabled ? undefined : '구도 분석이 꺼져 있습니다.');
  byId('fps').textContent = '—';
  byId('preset').value = '';
  byId('preset-result').textContent = '카메라를 시작한 뒤 해상도를 요청할 수 있습니다.';
  renderTrack();
  renderPreviewSize();
  setMessage(message, error);
}

async function startCamera() {
  if (!canStart || opening || document.hidden) return;
  stopCamera('카메라 권한과 연결을 확인하는 중입니다.');
  const attempt = new AbortController();
  session = attempt;
  opening = true;
  renderState();
  try {
    const result = await openCamera(media, requestedFacing, requestedDevice, attempt.signal);
    if (attempt.signal.aborted || document.hidden) {
      releaseStream(result.stream);
      if (session === attempt) stopCamera('페이지가 백그라운드로 이동해 카메라를 종료했습니다.');
      return;
    }

    stream = result.stream;
    const track = stream.getVideoTracks()[0];
    if (!track || track.readyState !== 'live') throw new DOMException('No live track', 'NotReadableError');
    track.addEventListener('ended', () => {
      if (session === attempt) stopCamera('카메라 연결이 끊겼습니다. 카메라를 다시 시작할 수 있습니다.', '카메라 스트림이 종료되었습니다.');
    }, { once: true });
    video.srcObject = stream;
    void listCameras();
    await video.play();
    if (session !== attempt) return;

    previewing = true;
    byId('preset-result').textContent = typeof track.applyConstraints === 'function'
      ? '현재 카메라에서 선택한 영상 크기를 요청합니다.' : '이 브라우저에서는 영상 크기를 다시 요청할 수 없습니다.';
    renderTrack(track);
    renderPreviewSize();
    stopFps = watchFps(video, (rate) => { byId('fps').textContent = rate; });
    if (coachingEnabled && !reference.isBusy()) coach.start();
    const message = result.usedDefault
      ? '후면 카메라를 지정할 수 없어 기본 카메라를 열었습니다.'
      : '카메라 영상이 표시됩니다.';
    setMessage(reportedFacing ? message : `${message} 브라우저가 실제 방향을 알려주지 않습니다.`);
  } catch (error) {
    if (session === attempt) stopCamera('카메라를 시작하지 못했습니다.', errorMessage(error));
  } finally {
    opening = false;
    renderState();
  }
}

async function testResolution() {
  if (byId('apply-resolution').disabled) return;
  const currentSession = session;
  const track = stream.getVideoTracks()[0];
  const selection = byId('preset');
  const result = byId('preset-result');
  changingResolution = true;
  auto.cancel();
  renderState();
  result.textContent = '해상도를 요청하는 중입니다.';
  try {
    await requestResolution(track, selection.value);
    if (session !== currentSession) return;
    renderTrack(track);
    renderPreviewSize();
    result.textContent = `${selection.selectedOptions[0].textContent} 요청이 적용되었습니다. 실제 영상 크기는 위 미리보기 항목에서 확인하세요.`;
  } catch (error) {
    if (session === currentSession) {
      result.textContent = `선택한 영상 크기를 적용하지 못했습니다. (${error.name}${error.constraint ? ` · ${error.constraint}` : ''})`;
    }
  } finally {
    if (session === currentSession) {
      changingResolution = false;
      renderState();
    }
  }
}

function clearPhoto() {
  if (photoUrl) URL.revokeObjectURL(photoUrl);
  photoUrl = lastFile = undefined;
  byId('photo').removeAttribute('src');
  byId('download').removeAttribute('href');
  byId('photo-error').hidden = true;
  byId('photo-panel').hidden = true;
  byId('last-photo').disabled = true;
}

async function capture(automatic = false) {
  if (byId('capture').disabled) return;
  if (!automatic) auto.cancel();
  const currentSession = session;
  const isCurrent = () => session === currentSession;
  capturing = true;
  const magnification = zoom.read();
  renderState();
  if (lastFile) byId('photo-error').hidden = true;
  setMessage('사진을 촬영하는 중입니다.');
  try {
    const { blob, method, fallbackReason } = automatic || magnification > 1 ? { blob: await captureVideoFrame(video, magnification), method: 'Canvas' }
      : await takePhoto(video, stream.getVideoTracks()[0], isCurrent);
    if (!isCurrent()) return;
    const file = photoFile(blob);
    const url = URL.createObjectURL(blob);
    clearPhoto();
    lastFile = file;
    photoUrl = url;
    byId('photo-meta').textContent = `${automatic ? '자동 촬영 · ' : ''}${method}${magnification > 1 ? ` · ${magnification}×` : ''} · ${Math.ceil(blob.size / 1024)} KB${fallbackReason ? ` · ImageCapture 실패 (${fallbackReason})` : ''}`;
    byId('photo').src = photoUrl;
    byId('download').href = photoUrl;
    byId('download').download = lastFile.name;
    byId('share').hidden = typeof navigator.share !== 'function' || !navigator.canShare?.({ files: [lastFile] });
    byId('photo-panel').hidden = false;
    byId('last-photo').disabled = false;
    if (automatic) auto.cancel('자동 촬영한 사진을 저장할 수 있습니다.');
    setMessage('사진을 촬영했습니다. 아래 사진 영역에서 저장할 수 있습니다.');
  } catch (error) {
    if (isCurrent()) {
      if (automatic) auto.cancel('자동 촬영에 실패했습니다.');
      setMessage('촬영하지 못했습니다.', errorMessage(error));
    }
  } finally {
    if (isCurrent()) {
      capturing = false;
      renderState();
    }
  }
}

byId('start').addEventListener('click', startCamera);
byId('stop').addEventListener('click', () => stopCamera(
  opening ? '카메라 시작을 취소했습니다. 권한 창이 열려 있다면 닫아 주세요.' : '카메라를 종료했습니다.',
));
byId('flip').addEventListener('click', () => {
  requestedFacing = nextFacing();
  requestedDevice = byId('device').value = '';
  void startCamera();
});
byId('device').addEventListener('change', (event) => {
  requestedDevice = event.target.value;
  if (previewing) void startCamera();
});
byId('refresh').addEventListener('click', listCameras);
byId('capture').addEventListener('click', () => { void capture(); });
byId('last-photo').addEventListener('click', () => byId('photo-panel').scrollIntoView({ block: 'start' }));
modePicker.addEventListener('change', () => {
  if (reference.read() || reference.isBusy()) reference.clear();
  auto.cancel();
  analysisReady = false;
  renderState();
});
byId('apply-resolution').addEventListener('click', testResolution);
coachToggle.addEventListener('click', () => {
  coachingEnabled = !coachingEnabled;
  coachToggle.setAttribute('aria-pressed', String(coachingEnabled));
  if (previewing && coachingEnabled && !reference.isBusy()) coach.start();
  else {
    voice.stop();
    coach.stop(coachingEnabled ? undefined : '구도 분석이 꺼져 있습니다.');
    renderState();
  }
});
byId('share').addEventListener('click', async () => {
  const file = lastFile;
  byId('photo-error').hidden = true;
  try {
    await navigator.share({ files: [file] });
  } catch (error) {
    if (file === lastFile && error.name !== 'AbortError') {
      byId('photo-error').textContent = `공유 메뉴를 열지 못했습니다. 파일로 저장해 보세요. (${error.name})`;
      byId('photo-error').hidden = false;
    }
  }
});
byId('discard').addEventListener('click', () => {
  clearPhoto();
  if (previewing) setMessage('사진을 지웠습니다. 카메라 영상이 표시됩니다.');
  byId(previewing ? 'capture' : 'start').focus();
});
byId('photo').addEventListener('load', (event) => {
  const image = event.currentTarget;
  if (image.naturalWidth) byId('photo-meta').textContent += ` · ${image.naturalWidth} × ${image.naturalHeight} px`;
});
byId('photo').addEventListener('error', () => {
  if (!photoUrl) return;
  byId('photo-error').textContent = '이 브라우저에서 사진 미리보기를 표시할 수 없습니다. 원본 파일을 저장할 수 있습니다.';
  byId('photo-error').hidden = false;
});
for (const event of ['loadeddata', 'resize', 'playing']) video.addEventListener(event, renderPreviewSize);
media?.addEventListener?.('devicechange', listCameras);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && session) stopCamera('페이지가 백그라운드로 이동해 카메라를 종료했습니다.');
});
window.addEventListener('pagehide', () => {
  if (session) stopCamera('페이지를 떠나 카메라를 종료했습니다.');
  clearPhoto();
  reference.clear();
});

renderCompatibility();
renderTrack();
renderState();
byId('refresh').disabled = !canList;
setMessage(canStart ? '카메라 시작을 누르면 접근 권한을 요청합니다.' : '이 환경에서 카메라를 시작할 수 없습니다.',
  canStart ? '' : window.isSecureContext ? '브라우저에서 카메라 미리보기 API를 제공하지 않습니다.' : 'HTTPS 또는 이 기기의 localhost에서 열어 주세요.');
void listCameras();
void registerOffline(byId('offline-status'), byId('offline-update'), () => {
  if (session) stopCamera('업데이트를 위해 카메라를 종료했습니다.');
});
