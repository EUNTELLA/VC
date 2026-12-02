// Created: 2026-12-02 22:47:19
(function () {
  const slides = [...document.querySelectorAll('.slide')];
  const byId = id => document.getElementById(id);
  let current = 0;
  let elapsed = 0;
  let timer = null;
  let lastTick = 0;
  if (location.protocol === 'file:') byId('download-package').hidden = true;
  function go(index, updateHash = true) {
    current = Math.max(0, Math.min(slides.length - 1, index));
    slides.forEach((slide, i) => {
      const active = i === current; slide.classList.toggle('is-active', active);
      slide.setAttribute('aria-hidden', String(!active)); slide.inert = !active;
    });
    byId('page-count').textContent = `${current + 1} / ${slides.length}`;
    byId('progress').style.width = `${(current + 1) / slides.length * 100}%`;
    byId('previous').disabled = current === 0; byId('next').disabled = current === slides.length - 1;
    byId('notes-title').textContent = `${current + 1}. ${slides[current].dataset.title}`;
    byId('notes-text').textContent = slides[current].dataset.note;
    document.querySelectorAll('#overview-list button').forEach((button, i) => button.classList.toggle('is-active', i === current));
    if (updateHash) location.hash = String(current + 1);
  }
  function fromHash() { const value = Number(location.hash.slice(1)); go(Number.isInteger(value) && value >= 1 ? value - 1 : 0, false); }
  function openDialog(id) { if (!byId(id).open) byId(id).showModal(); }
  slides.forEach((slide, i) => {
    const button = document.createElement('button'); button.type = 'button'; button.textContent = `${String(i+1).padStart(2,'0')}  ${slide.dataset.title}`;
    button.addEventListener('click', () => { byId('overview').close(); go(i); }); byId('overview-list').appendChild(button);
  });
  byId('previous').addEventListener('click', () => go(current - 1)); byId('next').addEventListener('click', () => go(current + 1));
  byId('overview-open').addEventListener('click', () => openDialog('overview'));
  byId('notes-open').addEventListener('click', () => openDialog('notes'));
  document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => byId(button.dataset.close).close()));
  function toggleTimer() {
    if (timer) { clearInterval(timer); timer = null; return; }
    lastTick = Date.now();
    timer = setInterval(() => { elapsed += Date.now() - lastTick; lastTick = Date.now(); const total = Math.floor(elapsed/1000); byId('timer-toggle').textContent = `${String(Math.floor(total/60)).padStart(2,'0')}:${String(total%60).padStart(2,'0')}`; }, 250);
  }
  byId('timer-toggle').addEventListener('click', toggleTimer);
  async function fullscreen() {
    try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); }
    catch (error) { byId('toast').textContent = '브라우저의 F11 또는 전체 화면 메뉴를 사용하세요.'; byId('toast').hidden = false; setTimeout(() => { byId('toast').hidden = true; }, 4000); }
  }
  byId('fullscreen').addEventListener('click', fullscreen);
  document.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.target.closest('input,textarea,select,[contenteditable="true"]')) return;
    if (byId('overview').open || byId('notes').open) return;
    if (['ArrowRight','PageDown',' '].includes(event.key)) { event.preventDefault(); go(current + 1); }
    else if (['ArrowLeft','PageUp'].includes(event.key)) { event.preventDefault(); go(current - 1); }
    else if (event.key === 'Home') { event.preventDefault(); go(0); }
    else if (event.key === 'End') { event.preventDefault(); go(slides.length - 1); }
    else if (event.key.toLowerCase() === 'o') openDialog('overview');
    else if (event.key.toLowerCase() === 'n') openDialog('notes');
    else if (event.key.toLowerCase() === 't') toggleTimer();
    else if (event.key.toLowerCase() === 'f') fullscreen();
  });
  let startX = null;
  document.querySelector('.deck').addEventListener('touchstart', event => { startX = event.touches[0].clientX; }, { passive:true });
  document.querySelector('.deck').addEventListener('touchend', event => { if (startX === null) return; const delta = event.changedTouches[0].clientX - startX; if (Math.abs(delta)>80) go(current + (delta < 0 ? 1 : -1)); startX=null; }, { passive:true });
  window.addEventListener('hashchange', fromHash);
  let overlapping = false;
  byId('overlap-toggle').addEventListener('click', () => {
    overlapping = !overlapping; byId('overlap-row').hidden = !overlapping;
    byId('overlap-toggle').textContent = overlapping ? '겹치는 활동 제거' : '겹치는 활동 추가';
    byId('overlap-toggle').setAttribute('aria-pressed', String(overlapping));
    byId('sum-time').textContent = overlapping ? '4시간' : '2시간'; byId('union-time').textContent = overlapping ? '3시간' : '2시간';
  });
  let connected = true, changedA = false, changedB = false;
  function syncView() {
    if (!connected) { byId('sync-state').textContent = '오프라인'; byId('sync-explanation').textContent = '이 기기에 변경을 보관합니다. 두 기기를 각각 수정해 보세요.'; }
    else if (changedA && changedB) { byId('sync-state').textContent = '충돌 확인'; byId('sync-explanation').textContent = '같은 기록을 각 기기에서 바꿨습니다. 자동으로 덮어쓰지 않습니다.'; }
    else { const value = changedA ? 'A가 바꾼 기록' : changedB ? 'B가 바꾼 기록' : byId('device-a').textContent; byId('device-a').textContent=value;byId('device-b').textContent=value;changedA=false;changedB=false;byId('sync-state').textContent='연결됨'; }
    byId('conflict-actions').hidden = !(connected && changedA && changedB);
    byId('network-toggle').textContent = connected ? '연결 끊기' : '재연결';
  }
  byId('network-toggle').addEventListener('click', () => { connected = !connected; syncView(); });
  byId('edit-a').addEventListener('click', () => { changedA=true;byId('device-a').textContent='A가 바꾼 기록';syncView(); });
  byId('edit-b').addEventListener('click', () => { changedB=true;byId('device-b').textContent='B가 바꾼 기록';syncView(); });
  ['a','b'].forEach(key => byId('keep-'+key).addEventListener('click', () => {
    const keep=byId('device-'+key).textContent; const losing=byId('device-'+(key==='a'?'b':'a')).textContent;
    byId('device-a').textContent=keep;byId('device-b').textContent=keep;changedA=false;changedB=false;syncView();
    byId('sync-explanation').textContent=`두 기기에 같은 내용을 반영했습니다. 제외된 ‘${losing}’는 복구용으로 남기는 구조입니다. (설명용 모형)`;
  }));
  fromHash();
})();
