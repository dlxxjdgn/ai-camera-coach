export function createVoice(button, label) {
  const synth = window.speechSynthesis;
  let voice;
  let pending;
  let lastText = '';
  let lastAt = -Infinity;

  function stop(message = '한국어 음성 안내가 꺼져 있습니다.') {
    const speaking = Boolean(pending);
    voice = pending = undefined;
    if (speaking) synth.cancel();
    lastText = '';
    lastAt = -Infinity;
    button.textContent = '음성 안내 켜기';
    button.setAttribute('aria-pressed', 'false');
    label.textContent = message;
  }

  function speak(message) {
    const utterance = new SpeechSynthesisUtterance(message);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = 0.93;
    pending = utterance;
    utterance.onend = () => { if (pending === utterance) pending = undefined; };
    utterance.onerror = () => {
      if (pending === utterance) stop('음성을 재생할 수 없습니다. 화면 안내를 확인하세요.');
    };
    synth.speak(utterance);
  }

  button.addEventListener('click', () => {
    if (voice) { stop(); return; }
    voice = synth?.getVoices().find(item => item.localService && /^ko(?:[-_]|$)/i.test(item.lang));
    if (!voice || typeof window.SpeechSynthesisUtterance !== 'function') {
      stop('기기 내 한국어 음성을 찾을 수 없습니다. 화면 안내를 사용할 수 있습니다.');
      return;
    }
    button.textContent = '음성 안내 끄기';
    button.setAttribute('aria-pressed', 'true');
    label.textContent = '한국어 음성 안내가 켜져 있습니다.';
    lastAt = performance.now();
    speak('한국어 음성 안내를 시작합니다.');
  });

  return {
    stop,
    guide(message, now) {
      if (!voice || !message || pending || message === lastText || now - lastAt < 3500) return;
      lastAt = now;
      lastText = message;
      speak(message);
    },
  };
}
