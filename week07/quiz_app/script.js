// Created: 2026-10-08 12:04:26

const CATEGORY_LABELS = {
  history: "한국사",
  science: "과학",
  geography: "지리",
  general: "일반 상식",
};

// 10 questions per category, 40 total. Only well-established facts are
// used here to avoid presenting hallucinated trivia as ground truth.
const QUESTIONS = [
  // 한국사 (history)
  {
    id: "history-1",
    category: "history",
    question: "조선을 건국한 인물은?",
    choices: ["이성계", "왕건", "김유신", "이방원"],
    answerIndex: 0,
    explanation: "이성계(태조)가 1392년 고려를 무너뜨리고 조선을 건국했다.",
  },
  {
    id: "history-2",
    category: "history",
    question: "세종대왕이 창제한 문자는?",
    choices: ["훈민정음", "이두", "향찰", "한자"],
    answerIndex: 0,
    explanation: "세종대왕이 1443년 창제하고 1446년 반포한 문자가 훈민정음(한글)이다.",
  },
  {
    id: "history-3",
    category: "history",
    question: "고려를 건국한 인물은?",
    choices: ["왕건", "이성계", "궁예", "견훤"],
    answerIndex: 0,
    explanation: "왕건(태조)이 918년 고려를 건국했다.",
  },
  {
    id: "history-4",
    category: "history",
    question: "임진왜란이 일어난 세기는?",
    choices: ["16세기", "15세기", "17세기", "18세기"],
    answerIndex: 0,
    explanation: "임진왜란은 1592년에 발발했으므로 16세기(1501~1600년)에 해당한다.",
  },
  {
    id: "history-5",
    category: "history",
    question: "삼국 통일을 완성한 신라의 왕은?",
    choices: ["문무왕", "진흥왕", "선덕여왕", "무열왕"],
    answerIndex: 0,
    explanation: "무열왕이 통일 전쟁을 시작했고, 뒤를 이은 문무왕이 676년 당군을 몰아내며 통일을 완성했다.",
  },
  {
    id: "history-6",
    category: "history",
    question: "거북선을 만들어 임진왜란에서 활약한 장군은?",
    choices: ["이순신", "권율", "김시민", "곽재우"],
    answerIndex: 0,
    explanation: "이순신 장군이 거북선과 판옥선으로 임진왜란 중 일본 수군을 격파했다.",
  },
  {
    id: "history-7",
    category: "history",
    question: "대한민국 정부가 수립된 연도는?",
    choices: ["1948년", "1945년", "1950년", "1953년"],
    answerIndex: 0,
    explanation: "1945년은 광복, 1948년 8월 15일에 대한민국 정부가 수립되었다.",
  },
  {
    id: "history-8",
    category: "history",
    question: "6.25 전쟁(한국전쟁)이 발발한 연도는?",
    choices: ["1950년", "1945년", "1953년", "1948년"],
    answerIndex: 0,
    explanation: "1950년 6월 25일 북한의 남침으로 한국전쟁이 발발했고, 1953년 정전협정이 체결되었다.",
  },
  {
    id: "history-9",
    category: "history",
    question: "조선시대 집현전을 설치한 왕은?",
    choices: ["세종", "태종", "성종", "영조"],
    answerIndex: 0,
    explanation: "세종이 집현전을 학문 연구 기관으로 확대·개편해 활용했다.",
  },
  {
    id: "history-10",
    category: "history",
    question: "대한민국 임시정부가 처음 수립된 도시는?",
    choices: ["상하이", "베이징", "도쿄", "하와이"],
    answerIndex: 0,
    explanation: "1919년 3·1운동 이후 중국 상하이에서 대한민국 임시정부가 수립되었다.",
  },

  // 과학 (science)
  {
    id: "science-1",
    category: "science",
    question: "물의 화학식은?",
    choices: ["H2O", "CO2", "NaCl", "O2"],
    answerIndex: 0,
    explanation: "물 분자는 수소 원자 2개와 산소 원자 1개로 이루어져 H2O로 표기한다.",
  },
  {
    id: "science-2",
    category: "science",
    question: "지구에서 가장 가까운 항성은?",
    choices: ["태양", "북극성", "시리우스", "프록시마 센타우리"],
    answerIndex: 0,
    explanation: "태양은 지구로부터 약 1억 5000만km 떨어져 있어 가장 가까운 항성이다.",
  },
  {
    id: "science-3",
    category: "science",
    question: "사람의 혈액을 온몸으로 순환시키는 기관은?",
    choices: ["심장", "간", "폐", "신장"],
    answerIndex: 0,
    explanation: "심장이 펌프 작용으로 혈액을 온몸에 순환시킨다.",
  },
  {
    id: "science-4",
    category: "science",
    question: "식물이 빛을 이용해 양분을 만드는 과정은?",
    choices: ["광합성", "호흡", "증산작용", "발효"],
    answerIndex: 0,
    explanation: "광합성은 식물이 빛 에너지로 이산화탄소와 물을 포도당과 산소로 바꾸는 과정이다.",
  },
  {
    id: "science-5",
    category: "science",
    question: "원소기호 'O'가 나타내는 원소는?",
    choices: ["산소", "금", "철", "질소"],
    answerIndex: 0,
    explanation: "원소기호 O는 산소(Oxygen)를 나타낸다.",
  },
  {
    id: "science-6",
    category: "science",
    question: "빛은 진공에서 1초에 약 몇 km를 이동하는가?",
    choices: ["약 30만km", "약 3만km", "약 300만km", "약 3000km"],
    answerIndex: 0,
    explanation: "빛의 속도는 진공에서 초속 약 299,792km, 흔히 약 30만km/s로 쓴다.",
  },
  {
    id: "science-7",
    category: "science",
    question: "인체에서 가장 넓은 면적을 차지하는 기관은?",
    choices: ["피부", "간", "폐", "대장"],
    answerIndex: 0,
    explanation: "피부는 인체에서 가장 넓은 면적을 차지하는 기관이다.",
  },
  {
    id: "science-8",
    category: "science",
    question: "DNA의 이중나선 구조를 밝혀낸 과학자는?",
    choices: [
      "왓슨과 크릭",
      "아인슈타인과 보어",
      "뉴턴과 갈릴레이",
      "다윈과 멘델",
    ],
    answerIndex: 0,
    explanation: "제임스 왓슨과 프랜시스 크릭이 1953년 DNA의 이중나선 구조를 발표했다.",
  },
  {
    id: "science-9",
    category: "science",
    question: "태양계에서 가장 큰 행성은?",
    choices: ["목성", "토성", "지구", "화성"],
    answerIndex: 0,
    explanation: "목성은 태양계에서 가장 큰 행성으로, 지름이 지구의 약 11배다.",
  },
  {
    id: "science-10",
    category: "science",
    question: "물이 어는 온도는 섭씨 몇 도인가?",
    choices: ["0도", "100도", "-10도", "10도"],
    answerIndex: 0,
    explanation: "표준 대기압에서 물의 어는점(빙점)은 섭씨 0도다.",
  },

  // 지리 (geography)
  {
    id: "geography-1",
    category: "geography",
    question: "대한민국의 수도는?",
    choices: ["서울", "부산", "인천", "대전"],
    answerIndex: 0,
    explanation: "서울은 대한민국의 수도이자 최대 도시다.",
  },
  {
    id: "geography-2",
    category: "geography",
    question: "세계에서 가장 긴 강으로 흔히 꼽히는 강은?",
    choices: ["나일강", "아마존강", "양쯔강", "미시시피강"],
    answerIndex: 0,
    explanation: "나일강은 전통적으로 세계에서 가장 긴 강으로 꼽히며(측정 방식에 따라 아마존강과 비교되기도 한다), 일반 상식 수준에서는 나일강이 정답으로 통용된다.",
  },
  {
    id: "geography-3",
    category: "geography",
    question: "세계에서 가장 높은 산은?",
    choices: ["에베레스트산", "킬리만자로산", "K2", "몽블랑"],
    answerIndex: 0,
    explanation: "에베레스트산은 해발 약 8,849m로 세계에서 가장 높은 산이다.",
  },
  {
    id: "geography-4",
    category: "geography",
    question: "대한민국에서 가장 큰 섬은?",
    choices: ["제주도", "울릉도", "거제도", "강화도"],
    answerIndex: 0,
    explanation: "제주도는 대한민국에서 면적이 가장 큰 섬이다.",
  },
  {
    id: "geography-5",
    category: "geography",
    question: "세계에서 가장 넓은 대륙은?",
    choices: ["아시아", "아프리카", "유럽", "북아메리카"],
    answerIndex: 0,
    explanation: "아시아는 지구 육지 면적의 약 30%를 차지하는 가장 넓은 대륙이다.",
  },
  {
    id: "geography-6",
    category: "geography",
    question: "사하라 사막이 위치한 대륙은?",
    choices: ["아프리카", "아시아", "호주", "남아메리카"],
    answerIndex: 0,
    explanation: "사하라 사막은 아프리카 대륙 북부에 위치한다.",
  },
  {
    id: "geography-7",
    category: "geography",
    question: "일본의 수도는?",
    choices: ["도쿄", "오사카", "교토", "삿포로"],
    answerIndex: 0,
    explanation: "도쿄는 일본의 수도이자 최대 도시다.",
  },
  {
    id: "geography-8",
    category: "geography",
    question: "세계에서 가장 넓은 대양은?",
    choices: ["태평양", "대서양", "인도양", "북극해"],
    answerIndex: 0,
    explanation: "태평양은 지구에서 가장 넓고 깊은 대양이다.",
  },
  {
    id: "geography-9",
    category: "geography",
    question: "미국의 수도는?",
    choices: ["워싱턴 D.C.", "뉴욕", "로스앤젤레스", "시카고"],
    answerIndex: 0,
    explanation: "미국의 수도는 워싱턴 D.C.이며, 뉴욕은 최대 도시이지만 수도는 아니다.",
  },
  {
    id: "geography-10",
    category: "geography",
    question: "한반도를 남북으로 가르는 군사 경계선을 부르는 이름은?",
    choices: ["휴전선", "국경선", "해안선", "등고선"],
    answerIndex: 0,
    explanation: "1953년 정전협정으로 설정된 군사분계선을 휴전선이라 부른다.",
  },

  // 일반 상식 (general)
  {
    id: "general-1",
    category: "general",
    question: "평년 기준 1년은 며칠인가?",
    choices: ["365일", "360일", "366일", "364일"],
    answerIndex: 0,
    explanation: "평년은 365일이며, 4년마다 돌아오는 윤년은 366일이다.",
  },
  {
    id: "general-2",
    category: "general",
    question: "하계 올림픽은 몇 년마다 열리는가?",
    choices: ["4년", "2년", "3년", "5년"],
    answerIndex: 0,
    explanation: "하계 올림픽과 동계 올림픽은 각각 4년 주기로 열리며, 서로 2년 간격으로 번갈아 개최된다.",
  },
  {
    id: "general-3",
    category: "general",
    question: "무지개는 보통 몇 가지 색으로 이루어져 있다고 하는가?",
    choices: ["7가지", "5가지", "6가지", "8가지"],
    answerIndex: 0,
    explanation: "무지개는 흔히 빨주노초파남보 7가지 색으로 구분한다.",
  },
  {
    id: "general-4",
    category: "general",
    question: "하루는 몇 시간인가?",
    choices: ["24시간", "12시간", "48시간", "20시간"],
    answerIndex: 0,
    explanation: "하루는 지구 자전 주기를 기준으로 24시간이다.",
  },
  {
    id: "general-5",
    category: "general",
    question: "표준 피아노 건반은 총 몇 개인가?",
    choices: ["88개", "76개", "100개", "64개"],
    answerIndex: 0,
    explanation: "표준 피아노는 흰 건반 52개와 검은 건반 36개, 총 88개의 건반으로 이루어져 있다.",
  },
  {
    id: "general-6",
    category: "general",
    question: "체스에서 가장 강력한(이동이 자유로운) 기물은?",
    choices: ["퀸", "킹", "룩", "비숍"],
    answerIndex: 0,
    explanation: "퀸은 가로·세로·대각선 모든 방향으로 원하는 만큼 이동할 수 있어 가장 강력한 기물로 꼽힌다.",
  },
  {
    id: "general-7",
    category: "general",
    question: "세계보건기구(WHO)의 본부가 위치한 도시는?",
    choices: ["제네바", "뉴욕", "파리", "런던"],
    answerIndex: 0,
    explanation: "세계보건기구(WHO) 본부는 스위스 제네바에 있다.",
  },
  {
    id: "general-8",
    category: "general",
    question: "노벨상을 제정한 인물은?",
    choices: ["알프레드 노벨", "토마스 에디슨", "알버트 아인슈타인", "벤저민 프랭클린"],
    answerIndex: 0,
    explanation: "다이너마이트를 발명한 알프레드 노벨이 유언으로 재산을 기부해 노벨상을 제정했다.",
  },
  {
    id: "general-9",
    category: "general",
    question: "축구 경기에서 한 팀의 경기 출전 선수는 몇 명인가(골키퍼 포함)?",
    choices: ["11명", "10명", "9명", "12명"],
    answerIndex: 0,
    explanation: "축구는 골키퍼 1명을 포함해 한 팀 11명이 경기에 출전한다.",
  },
  {
    id: "general-10",
    category: "general",
    question: "커피의 원료가 되는 식물은?",
    choices: ["커피나무", "카카오나무", "차나무", "사탕수수"],
    answerIndex: 0,
    explanation: "커피콩은 커피나무 열매 속의 씨앗을 가공한 것이다.",
  },
];

const startScreenEl = document.getElementById("start-screen");
const categoryGridEl = document.getElementById("category-grid");
const startBtn = document.getElementById("start-btn");

const quizScreenEl = document.getElementById("quiz-screen");
const quizProgressEl = document.getElementById("quiz-progress");
const quizQuestionEl = document.getElementById("quiz-question");
const choicesEl = document.getElementById("choices");
const feedbackEl = document.getElementById("feedback");
const nextBtn = document.getElementById("next-btn");

const resultScreenEl = document.getElementById("result-screen");
const resultScoreEl = document.getElementById("result-score");
const resultTimeEl = document.getElementById("result-time");
const resultGradeEl = document.getElementById("result-grade");
const categoryBreakdownEl = document.getElementById("category-breakdown");
const reviewSectionEl = document.getElementById("review-section");
const reviewListEl = document.getElementById("review-list");
const nameEntryEl = document.getElementById("name-entry");
const playerNameInput = document.getElementById("player-name");
const submitScoreBtn = document.getElementById("submit-score-btn");
const leaderboardSectionEl = document.getElementById("leaderboard-section");
const leaderboardEl = document.getElementById("leaderboard");
const replayBtn = document.getElementById("replay-btn");

const RANKINGS_STORAGE_KEY = "week07_quiz_rankings";

function loadRankings() {
  const raw = localStorage.getItem(RANKINGS_STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveRankings(rankings) {
  localStorage.setItem(RANKINGS_STORAGE_KEY, JSON.stringify(rankings));
}

function createRankingId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

// 점수 구간별 등급 문구. 백분율(0~100) 기준.
function gradeMessage(percent) {
  if (percent >= 90) return "상식박사 🏆";
  if (percent >= 70) return "상식인 👍";
  if (percent >= 50) return "노력이 필요해요 📚";
  return "다시 도전해보세요 💪";
}

function formatElapsed(ms) {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}분 ${seconds}초`;
}

let selectedCategory = null;
let quizQuestions = [];
let currentIndex = 0;
let answered = false;
let quizStartTime = null;
// Collected here so the step-3 result screen can use it without
// re-deriving anything.
const answers = [];

categoryGridEl.addEventListener("click", (event) => {
  const card = event.target.closest(".category-card");
  if (!card) return;

  for (const el of categoryGridEl.querySelectorAll(".category-card")) {
    el.classList.toggle("selected", el === card);
  }
  selectedCategory = card.dataset.category;
  startBtn.disabled = false;
});

startBtn.addEventListener("click", () => {
  quizQuestions =
    selectedCategory === "all"
      ? QUESTIONS
      : QUESTIONS.filter((q) => q.category === selectedCategory);
  currentIndex = 0;
  answers.length = 0;
  quizStartTime = Date.now();

  startScreenEl.classList.add("hidden");
  quizScreenEl.classList.remove("hidden");
  renderQuestion();
});

function renderQuestion() {
  const q = quizQuestions[currentIndex];
  answered = false;

  quizProgressEl.textContent = `문제 ${currentIndex + 1} / ${quizQuestions.length}`;
  quizQuestionEl.textContent = q.question;
  feedbackEl.textContent = "";
  feedbackEl.className = "feedback";
  nextBtn.disabled = true;
  nextBtn.textContent =
    currentIndex === quizQuestions.length - 1 ? "결과 보기" : "다음 문제";

  choicesEl.innerHTML = "";
  q.choices.forEach((choiceText, index) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "choice-btn";
    btn.textContent = choiceText;
    btn.dataset.index = String(index);
    choicesEl.appendChild(btn);
  });
}

choicesEl.addEventListener("click", (event) => {
  const btn = event.target.closest(".choice-btn");
  if (!btn || answered) return;

  const q = quizQuestions[currentIndex];
  const selectedIndex = Number(btn.dataset.index);
  const isCorrect = selectedIndex === q.answerIndex;
  answered = true;
  answers.push({ id: q.id, correct: isCorrect, selectedIndex });

  for (const choiceBtn of choicesEl.querySelectorAll(".choice-btn")) {
    choiceBtn.disabled = true;
    const choiceIndex = Number(choiceBtn.dataset.index);
    if (choiceIndex === q.answerIndex) {
      choiceBtn.classList.add("correct");
    } else if (choiceIndex === selectedIndex) {
      choiceBtn.classList.add("incorrect");
    }
  }

  feedbackEl.textContent = isCorrect
    ? "정답입니다!"
    : `오답입니다. 정답은 "${q.choices[q.answerIndex]}" 입니다.`;
  feedbackEl.classList.add(isCorrect ? "correct" : "incorrect");
  nextBtn.disabled = false;
});

nextBtn.addEventListener("click", () => {
  if (currentIndex < quizQuestions.length - 1) {
    currentIndex += 1;
    renderQuestion();
  } else {
    quizScreenEl.classList.add("hidden");
    showResultScreen();
  }
});

function showResultScreen() {
  const total = answers.length;
  const score = answers.filter((a) => a.correct).length;
  const percent = total === 0 ? 0 : Math.round((score / total) * 100);

  resultScoreEl.textContent = `총점: ${score} / ${total} (${percent}%)`;
  resultTimeEl.textContent = `소요시간: ${formatElapsed(Date.now() - quizStartTime)}`;
  resultGradeEl.textContent = gradeMessage(percent);

  const wrongAnswers = answers.filter((a) => !a.correct);
  reviewListEl.innerHTML = "";
  if (wrongAnswers.length === 0) {
    reviewSectionEl.classList.add("hidden");
  } else {
    reviewSectionEl.classList.remove("hidden");
    for (const answer of wrongAnswers) {
      const question = QUESTIONS.find((q) => q.id === answer.id);
      const li = document.createElement("li");
      li.className = "review-item";
      li.innerHTML = `
        <div class="review-question">${question.question}</div>
        <div class="review-wrong">✗ 내 답: ${question.choices[answer.selectedIndex]}</div>
        <div class="review-correct">정답: ${question.choices[question.answerIndex]}</div>
        <div class="review-explanation">해설: ${question.explanation}</div>
      `;
      reviewListEl.appendChild(li);
    }
  }

  const byCategory = {};
  for (const answer of answers) {
    const question = QUESTIONS.find((q) => q.id === answer.id);
    const category = question.category;
    if (!byCategory[category]) byCategory[category] = { correct: 0, total: 0 };
    byCategory[category].total += 1;
    if (answer.correct) byCategory[category].correct += 1;
  }

  categoryBreakdownEl.innerHTML = "";
  for (const [category, stats] of Object.entries(byCategory)) {
    const li = document.createElement("li");
    li.textContent = `${CATEGORY_LABELS[category]}: ${stats.correct} / ${stats.total}`;
    categoryBreakdownEl.appendChild(li);
  }

  playerNameInput.value = "";
  nameEntryEl.classList.remove("hidden");
  leaderboardSectionEl.classList.add("hidden");

  resultScreenEl.dataset.score = String(score);
  resultScreenEl.dataset.total = String(total);
  resultScreenEl.classList.remove("hidden");
}

function renderLeaderboard() {
  const rankings = loadRankings()
    .slice()
    .sort((a, b) => b.score - a.score);

  leaderboardEl.innerHTML = "";
  for (const record of rankings) {
    const li = document.createElement("li");
    li.textContent = `${record.name} — ${record.score} / ${record.total}`;
    leaderboardEl.appendChild(li);
  }
}

submitScoreBtn.addEventListener("click", () => {
  const name = playerNameInput.value.trim() || "익명";
  const score = Number(resultScreenEl.dataset.score);
  const total = Number(resultScreenEl.dataset.total);

  const rankings = loadRankings();
  rankings.push({
    id: createRankingId(),
    name,
    score,
    total,
    playedAt: Date.now(),
  });
  saveRankings(rankings);

  nameEntryEl.classList.add("hidden");
  leaderboardSectionEl.classList.remove("hidden");
  renderLeaderboard();
});

replayBtn.addEventListener("click", () => {
  selectedCategory = null;
  startBtn.disabled = true;
  for (const el of categoryGridEl.querySelectorAll(".category-card")) {
    el.classList.remove("selected");
  }

  resultScreenEl.classList.add("hidden");
  startScreenEl.classList.remove("hidden");
});
