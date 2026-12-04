// Created: 2026-12-02 22:03:14
(function (root) {
  async function initialize({ status, install, update, saveDrafts }) {
    let prompt = null;
    let registration = null;
    let updating = false;
    const installed = () => root.matchMedia('(display-mode: standalone)').matches || root.navigator.standalone;
    root.addEventListener('beforeinstallprompt', event => {
      event.preventDefault(); prompt = event;
      install.classList.remove('hidden');
      status.textContent = '홈 화면에 설치하면 바로 열어 사용할 수 있어요.';
    });
    root.addEventListener('appinstalled', () => { install.classList.add('hidden'); status.textContent = '앱 설치가 완료됐어요.'; });
    install.addEventListener('click', async () => {
      if (!prompt) return;
      await prompt.prompt(); await prompt.userChoice; prompt = null;
      install.classList.add('hidden');
    });
    update.addEventListener('click', () => {
      if (!registration?.waiting || saveDrafts() === false) { status.textContent = '초안을 저장한 뒤 업데이트해 주세요.'; return; }
      updating = true;
      status.textContent = '초안을 보관하고 새 버전을 적용하고 있어요.';
      registration.waiting.postMessage({ type: 'SKIP_WAITING' });
    });
    const supported = 'serviceWorker' in root.navigator && /^https?:$/.test(root.location.protocol);
    if (!supported) { status.textContent = '온라인 웹앱을 열면 설치와 오프라인 실행을 지원합니다.'; return; }
    root.navigator.serviceWorker.addEventListener('controllerchange', () => { if (updating) root.location.reload(); });
    try {
      registration = await root.navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
      const showUpdate = () => {
        if (registration.waiting && root.navigator.serviceWorker.controller) {
          update.classList.remove('hidden'); status.textContent = '새 버전이 준비됐어요. 작성 중인 내용은 보관한 뒤 적용합니다.';
          const section = update.closest('details');
          if (section) section.open = true;
        }
      };
      registration.addEventListener('updatefound', () => {
        registration.installing?.addEventListener('statechange', showUpdate);
      });
      let timer;
      try { await Promise.race([root.navigator.serviceWorker.ready, new Promise((resolve, reject) => { timer = setTimeout(() => reject(new Error('Offline preparation timed out')), 20000); })]); }
      finally { clearTimeout(timer); }
      status.textContent = installed() ? '설치된 앱 · 오프라인 실행 준비 완료' : '오프라인 실행 준비 완료. 브라우저 메뉴에서 앱 설치 또는 홈 화면에 추가를 선택하세요.';
      showUpdate();
      root.document.addEventListener('visibilitychange', () => {
        if (root.document.visibilityState === 'visible' && root.navigator.onLine) registration.update().catch(() => {});
      });
    } catch (error) { status.textContent = '오프라인 준비를 완료하지 못했습니다. 연결 후 다시 열어주세요.'; }
  }
  root.DailyPWA = { initialize };
})(window);
