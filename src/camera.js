const preferredVideo = { width: { ideal: 1920 }, height: { ideal: 1080 } };

export async function openCamera(media, facing, deviceId, signal) {
  const request = (selection) => media.getUserMedia({
    audio: false,
    video: { ...preferredVideo, ...selection },
  });

  if (deviceId) {
    return { stream: await request({ deviceId: { exact: deviceId } }), usedDefault: false };
  }
  try {
    return { stream: await request({ facingMode: { exact: facing } }), usedDefault: false };
  } catch (error) {
    if (signal.aborted || facing !== 'environment' || !['OverconstrainedError', 'NotFoundError'].includes(error.name)) {
      throw error;
    }
    return { stream: await request({}), usedDefault: true };
  }
}

export function releaseStream(stream) {
  stream?.getTracks().forEach((track) => track.stop());
}

export function requestResolution(track, preset) {
  const [width, height] = preset.split('x').map(Number);
  const size = preset ? { width: { exact: width }, height: { exact: height } } : preferredVideo;
  return track.applyConstraints({ ...track.getConstraints?.(), ...size });
}

export function errorMessage(error) {
  const hints = {
    NotAllowedError: '브라우저 또는 운영체제 설정에서 이 사이트의 카메라 권한을 확인하세요.',
    NotFoundError: '요청한 카메라를 찾을 수 없습니다. 다른 카메라를 선택하거나 목록을 새로고침하세요.',
    NotReadableError: '카메라를 열 수 없습니다. 다른 앱의 카메라 사용 여부를 확인하세요.',
    OverconstrainedError: '요청한 방향 또는 기기를 사용할 수 없습니다. 다른 카메라를 선택하세요.',
    SecurityError: '이 브라우저에서 카메라 접근이 제한되어 있습니다.',
    AbortError: '카메라 동작이 중단되었습니다. 다시 시도하세요.',
  };
  return `${hints[error.name] || '요청을 완료하지 못했습니다. 다시 시도하세요.'} (${error.name || 'Error'}${error.constraint ? ` · ${error.constraint}` : ''})`;
}
