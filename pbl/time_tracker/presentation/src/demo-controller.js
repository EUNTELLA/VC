// Created: 2026-12-02 22:47:19
(function () {
  // The presentation copy has isolated keys and never calls an external service.
  window.fetch = async () => { throw new Error('발표용 예시는 네트워크를 사용하지 않습니다.'); };
  loadSettings = () => ({ apiKey: 'OFFLINE_DEMO_ONLY', model: 'sample-playback' });
  callOpenRouter = async (key, model, prompt, text) => {
    if (text.trim() !== window.DailyDemo.example) throw new Error('오프라인 시연은 위의 ‘예시 문장 넣기’로 제공되는 문장을 사용하세요. 실제 AI 호출은 온라인 앱에서 가능합니다.');
    await new Promise(resolve => setTimeout(resolve, 300));
    return { entries: [
      { title:'발표 연습',category:'study',startTime:'15:00',endTime:'16:00',status:'done' },
      { title:'자료 검토',category:'work',startTime:null,endTime:null,status:'done' }
    ], reflection:{ notes:'연습하니 발표 흐름이 더 명확해졌다. (발표용 모의 응답)' } };
  };
  const banner = document.createElement('div');
  banner.className = 'demo-banner';
  banner.innerHTML = '<strong>발표용 예시 · 모의 AI</strong><span>실제 계정·서버와 연결하지 않습니다.</span><div><button id="demo-home">홈</button><button id="demo-daily">일정</button><button id="demo-stats">통계</button><button id="demo-example">예시 문장 넣기</button><button id="demo-reset">예시 초기화</button></div>';
  document.body.prepend(banner);
  ['home','daily','stats'].forEach(view => document.getElementById('demo-' + view).addEventListener('click', () => setAppView(view)));
  document.getElementById('demo-reset').addEventListener('click', () => { window.DailyDemo.seed(true); location.reload(); });
  document.getElementById('demo-example').addEventListener('click', () => {
    selectDate(window.DailyDemo.today); setAppView('daily'); openAiPanel();
    els.dayInput.value = window.DailyDemo.example; els.dayInput.dispatchEvent(new Event('input', { bubbles:true }));
    updateSubmitEnabled(); showStatus('고정된 예시 응답을 재생합니다. 실제 AI 호출이 아닙니다.', false);
  });
  ['settings-btn','home-settings-btn','template-ai-btn'].forEach(id => {
    const button = document.getElementById(id); if (button) { button.disabled = true; button.title = '발표용 예시는 외부 API 설정을 사용하지 않습니다.'; }
  });
  setAppStatus('발표 예시 모드 · 변경 사항은 예시 저장소에만 보관됩니다.');
  updateSubmitEnabled();
})();
