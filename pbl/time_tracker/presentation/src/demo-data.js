// Created: 2026-12-02 22:47:19
(function (root) {
  const prefix = 'daily_presentation_demo_';
  let store;
  try { store = root.localStorage; store.setItem(prefix + 'probe', '1'); store.removeItem(prefix + 'probe'); }
  catch (error) {
    const values = new Map();
    store = { get length() { return values.size; }, key: i => [...values.keys()][i] || null,
      getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)), removeItem: key => values.delete(key) };
    Object.defineProperty(root, 'localStorage', { value: store });
  }
  const key = date => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
  const today = key(new Date());
  const sunday = new Date(); sunday.setDate(sunday.getDate() - sunday.getDay());
  const previous = new Date(sunday); previous.setDate(previous.getDate() - 7);
  const entry = (id, title, category, startTime, endTime, status = null) => ({ id, title, category, startTime, endTime, status, createdAt: '2026-12-02T00:00:00.000Z' });
  function seed(reset = false) {
    if (!reset && store.getItem(prefix + 'seed_date') === today) return;
    const keys = [];
    for (let i=0;i<store.length;i++) if (store.key(i).startsWith(prefix)) keys.push(store.key(i));
    keys.forEach(name => store.removeItem(name));
    store.setItem(prefix + 'entries_' + today, JSON.stringify([
      entry('demo-study','PBL 집중 개발','study','09:00','11:00','done'),
      entry('demo-work','프로젝트 기획 미팅','work','10:00','12:00'),
      entry('demo-missed','가벼운 운동','exercise','13:00','14:00','missed'),
      entry('demo-sleep','하루를 마무리하는 수면','sleep','23:00','07:00'),
      entry('demo-todo','결과보고서 검토','study',null,null,'done'),
      entry('demo-present','발표 순서 확인','work',null,null)
    ]));
    store.setItem(prefix + 'day_' + today, JSON.stringify({ motto:'작은 기록이 더 나은 내일을 만듭니다.', notes:'이 내용은 발표용 예시입니다. 실제 사용자 기록과 분리되어 있습니다.' }));
    store.setItem(prefix + 'entries_' + key(previous), JSON.stringify([entry('demo-previous','지난주 공부 기록','study','09:00','10:00','done')]));
    store.setItem(prefix + 'goals_' + key(sunday), JSON.stringify({ study:180, work:120 }));
    store.setItem(prefix + 'goals_' + key(previous), JSON.stringify({ study:120 }));
    store.setItem(prefix + 'templates', JSON.stringify([{ id:'demo-routine',name:'아침 루틴',entries:[{title:'아침 독서',category:'study',startTime:'07:00',endTime:'07:30'}] }]));
    store.setItem(prefix + 'seed_date', today);
  }
  root.DailyDemo = { prefix, today, seed, example: '오후 3시부터 4시까지 발표 연습을 했고, 자료 검토는 끝냈어. 연습하니 발표 흐름이 더 명확해졌어.' };
  seed();
})(window);
