const status = document.getElementById('update-status');
const retry = document.getElementById('retry-update');
const workers = navigator.serviceWorker;
const home = new URL('../', import.meta.url);

async function refresh() {
  retry.hidden = true;
  status.textContent = '새 버전을 확인하는 중입니다.';
  let timeout;
  const reopen = () => window.location.replace(home);
  try {
    if (!workers) throw new Error('Service worker unavailable');
    // This page is outside the cached asset list in older Camera Coach versions.
    const registration = await workers.register(new URL('sw.js', home), { updateViaCache: 'none' });
    await registration.update();
    if (registration.installing || registration.waiting) {
      status.textContent = '앱과 모델을 저장한 뒤 새 버전으로 전환합니다.';
      await new Promise((resolve, reject) => {
        const pending = registration.waiting || registration.installing;
        const cleanup = () => {
          pending.removeEventListener('statechange', check);
          workers.removeEventListener('controllerchange', check);
        };
        const check = () => {
          if (registration.waiting) registration.waiting.postMessage('APPLY_CAMERA_COACH_UPDATE');
          if (pending.state === 'redundant') { cleanup(); reject(new Error('Update installation failed')); }
          if (pending.state === 'activated' && workers.controller === pending) { cleanup(); resolve(); }
        };
        timeout = setTimeout(() => { cleanup(); reject(new Error('Update timed out')); }, 90000);
        pending.addEventListener('statechange', check);
        workers.addEventListener('controllerchange', check);
        check();
      });
    }
    reopen();
  } catch {
    status.textContent = '새 버전을 불러오지 못했습니다. 인터넷 연결을 확인하고 다시 시도하세요.';
    retry.hidden = false;
  } finally {
    clearTimeout(timeout);
  }
}

retry.addEventListener('click', refresh);
void refresh();
