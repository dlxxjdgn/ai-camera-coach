export async function registerOffline(status, apply, beforeReload) {
  if (!window.isSecureContext || !navigator.serviceWorker) {
    status.textContent = '오프라인 사용은 HTTPS와 서비스 워커를 지원하는 브라우저에서 가능합니다.';
    return;
  }
  const workers = navigator.serviceWorker;
  try {
    const scope = new URL('../', import.meta.url).href;
    const current = await workers.getRegistration(scope);
    const registration = current?.scope === scope ? current
      : await workers.register(new URL('../sw.js', import.meta.url), { updateViaCache: 'none' });
    let applying = false;
    apply.addEventListener('click', () => {
      if (!registration.waiting || applying) return;
      applying = true;
      apply.disabled = true;
      beforeReload();
      status.textContent = '새 버전으로 다시 여는 중입니다.';
      registration.waiting.postMessage('APPLY_CAMERA_COACH_UPDATE');
    });
    function updateStatus() {
      apply.hidden = !registration.waiting;
      status.textContent = registration.waiting ? '새 버전이 준비됐습니다.'
        : registration.active ? '오프라인에서 사용할 준비가 됐습니다.'
          : '오프라인에 필요한 앱과 모델을 저장하는 중입니다.';
    }
    function watchInstall() {
      const worker = registration.installing;
      worker?.addEventListener('statechange', () => {
        updateStatus();
        if (worker.state === 'redundant' && !registration.active && !registration.installing) {
          status.textContent = '오프라인 준비에 실패했습니다. 온라인에서 다시 열어 주세요.';
        }
      });
      updateStatus();
    }
    registration.addEventListener('updatefound', watchInstall);
    workers.addEventListener('controllerchange', () => {
      if (applying) window.location.reload();
      else updateStatus();
    });
    watchInstall();
    if (current === registration && navigator.onLine) void registration.update().catch(() => {});
  } catch {
    status.textContent = '오프라인 준비에 실패했습니다. 온라인에서 다시 열어 주세요.';
  }
}
