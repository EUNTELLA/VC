// Created: 2026-10-08 12:04:26

const CATEGORY_LABELS = {
  history: "한국사",
  science: "과학",
  geography: "지리",
  general: "일반 상식",
};

const DIFFICULTY_LABELS = {
  easy: "쉬움",
  medium: "보통",
  hard: "어려움",
};

// 점수 계산 규칙을 한곳에 모아 관리한다. 퀴즈 화면 로직은 이 객체의
// recordAnswer()만 호출하고, 점수 공식 자체는 이 블록 밖에서 건드리지 않는다.
const SCORE_RULES = {
  BASE_POINTS: 10,
  DIFFICULTY_MULTIPLIER: { easy: 1, medium: 1.5, hard: 2 },
  TIME_BONUS: 3,
  TIME_BONUS_WINDOW_SECONDS: 10, // 문제 화면이 뜬 시점부터 이 시간 미만에 답하면 보너스
  NO_HINT_BONUS: 2,
  // 콤보 보너스는 해당 연속 횟수에 "도달한" 문항에서 한 번만 지급된다
  // (예: 3연속째 문항에서만 +2, 4·6·7연속째는 보너스 없음).
  COMBO_BONUS_AT: { 3: 2, 5: 5, 10: 10 },
};

const ScoreManager = {
  total: 0,
  streak: 0,

  reset() {
    this.total = 0;
    this.streak = 0;
  },

  // isCorrect/difficulty/elapsedSeconds/hintUsed를 넘기면 total·streak를
  // 갱신하고, 화면에 보여줄 점수 내역(breakdown)을 반환한다.
  recordAnswer({ isCorrect, difficulty, elapsedSeconds, hintUsed }) {
    if (!isCorrect) {
      this.streak = 0;
      return {
        isCorrect: false,
        basePoints: 0,
        timeBonus: 0,
        noHintBonus: 0,
        comboBonus: 0,
        pointsEarned: 0,
        streak: this.streak,
      };
    }

    this.streak += 1;

    const basePoints = Math.round(
      SCORE_RULES.BASE_POINTS * SCORE_RULES.DIFFICULTY_MULTIPLIER[difficulty]
    );
    const timeBonus =
      elapsedSeconds < SCORE_RULES.TIME_BONUS_WINDOW_SECONDS
        ? SCORE_RULES.TIME_BONUS
        : 0;
    const noHintBonus = hintUsed ? 0 : SCORE_RULES.NO_HINT_BONUS;
    const comboBonus = SCORE_RULES.COMBO_BONUS_AT[this.streak] || 0;

    const pointsEarned = basePoints + timeBonus + noHintBonus + comboBonus;
    this.total += pointsEarned;

    return {
      isCorrect: true,
      basePoints,
      timeBonus,
      noHintBonus,
      comboBonus,
      pointsEarned,
      streak: this.streak,
    };
  },
};

// 10 questions per category, 40 total. Only well-established facts are
// used here to avoid presenting hallucinated trivia as ground truth.
const QUESTIONS = [
  // 한국사 (history)
  {
    id: "history-1",
    category: "history",
    difficulty: "easy",
    question: "조선을 건국한 인물은?",
    choices: ["이성계", "왕건", "김유신", "이방원"],
    answerIndex: 0,
    explanation: "이성계(태조)가 1392년 고려를 무너뜨리고 조선을 건국했다.",
    hint: "위화도 회군을 주도한 인물을 떠올려보세요.",
  },
  {
    id: "history-2",
    category: "history",
    difficulty: "easy",
    question: "세종대왕이 창제한 문자는?",
    choices: ["이두", "훈민정음", "향찰", "한자"],
    answerIndex: 1,
    explanation: "세종대왕이 1443년 창제하고 1446년 반포한 문자가 훈민정음(한글)이다.",
    hint: "이 왕은 집현전도 설치했습니다.",
  },
  {
    id: "history-3",
    category: "history",
    difficulty: "easy",
    question: "고려를 건국한 인물은?",
    choices: ["이성계", "궁예", "왕건", "견훤"],
    answerIndex: 2,
    explanation: "왕건(태조)이 918년 고려를 건국했다.",
    hint: "고려의 '왕'씨 성을 가진 시조입니다.",
  },
  {
    id: "history-4",
    category: "history",
    difficulty: "medium",
    question: "임진왜란이 일어난 세기는?",
    choices: ["15세기", "17세기", "18세기", "16세기"],
    answerIndex: 3,
    explanation: "임진왜란은 1592년에 발발했으므로 16세기(1501~1600년)에 해당한다.",
    hint: "1592년이 몇 세기에 속하는지 계산해보세요.",
  },
  {
    id: "history-5",
    category: "history",
    difficulty: "hard",
    question: "삼국 통일을 완성한 신라의 왕은?",
    choices: ["문무왕", "진흥왕", "선덕여왕", "무열왕"],
    answerIndex: 0,
    explanation: "무열왕이 통일 전쟁을 시작했고, 뒤를 이은 문무왕이 676년 당군을 몰아내며 통일을 완성했다.",
    hint: "통일을 '시작'한 왕과 '완성'한 왕은 다른 인물입니다.",
  },
  {
    id: "history-6",
    category: "history",
    difficulty: "easy",
    question: "거북선을 만들어 임진왜란에서 활약한 장군은?",
    choices: ["권율", "이순신", "김시민", "곽재우"],
    answerIndex: 1,
    explanation: "이순신 장군이 거북선과 판옥선으로 임진왜란 중 일본 수군을 격파했다.",
    hint: "명량해전과 한산도대첩을 이끈 장군입니다.",
  },
  {
    id: "history-7",
    category: "history",
    difficulty: "medium",
    question: "대한민국 정부가 수립된 연도는?",
    choices: ["1945년", "1950년", "1948년", "1953년"],
    answerIndex: 2,
    explanation: "1945년은 광복, 1948년 8월 15일에 대한민국 정부가 수립되었다.",
    hint: "광복(1945년)보다 3년 뒤입니다.",
  },
  {
    id: "history-8",
    category: "history",
    difficulty: "medium",
    question: "6.25 전쟁(한국전쟁)이 발발한 연도는?",
    choices: ["1945년", "1953년", "1948년", "1950년"],
    answerIndex: 3,
    explanation: "1950년 6월 25일 북한의 남침으로 한국전쟁이 발발했고, 1953년 정전협정이 체결되었다.",
    hint: "정전협정은 이보다 3년 뒤인 1953년에 체결되었습니다.",
  },
  {
    id: "history-9",
    category: "history",
    difficulty: "medium",
    question: "조선시대 집현전을 설치한 왕은?",
    choices: ["세종", "태종", "성종", "영조"],
    answerIndex: 0,
    explanation: "세종이 집현전을 학문 연구 기관으로 확대·개편해 활용했다.",
    hint: "훈민정음을 창제한 왕과 동일 인물입니다.",
  },
  {
    id: "history-10",
    category: "history",
    difficulty: "hard",
    question: "대한민국 임시정부가 처음 수립된 도시는?",
    choices: ["베이징", "상하이", "도쿄", "하와이"],
    answerIndex: 1,
    explanation: "1919년 3·1운동 이후 중국 상하이에서 대한민국 임시정부가 수립되었다.",
    hint: "3·1운동 직후 중국의 한 도시에서 수립되었습니다.",
  },

  // 과학 (science)
  {
    id: "science-1",
    category: "science",
    difficulty: "easy",
    question: "물의 화학식은?",
    choices: ["CO2", "NaCl", "H2O", "O2"],
    answerIndex: 2,
    explanation: "물 분자는 수소 원자 2개와 산소 원자 1개로 이루어져 H2O로 표기한다.",
    hint: "수소 원자 두 개와 산소 원자 하나로 이루어져 있습니다.",
  },
  {
    id: "science-2",
    category: "science",
    difficulty: "medium",
    question: "지구에서 가장 가까운 항성은?",
    choices: ["북극성", "시리우스", "프록시마 센타우리", "태양"],
    answerIndex: 3,
    explanation: "태양은 지구로부터 약 1억 5000만km 떨어져 있어 가장 가까운 항성이다.",
    hint: "우리가 매일 보는 그 별입니다.",
  },
  {
    id: "science-3",
    category: "science",
    difficulty: "easy",
    question: "사람의 혈액을 온몸으로 순환시키는 기관은?",
    choices: ["심장", "간", "폐", "신장"],
    answerIndex: 0,
    explanation: "심장이 펌프 작용으로 혈액을 온몸에 순환시킨다.",
    hint: "펌프처럼 수축과 이완을 반복하는 장기입니다.",
  },
  {
    id: "science-4",
    category: "science",
    difficulty: "easy",
    question: "식물이 빛을 이용해 양분을 만드는 과정은?",
    choices: ["호흡", "광합성", "증산작용", "발효"],
    answerIndex: 1,
    explanation: "광합성은 식물이 빛 에너지로 이산화탄소와 물을 포도당과 산소로 바꾸는 과정이다.",
    hint: "이산화탄소와 물로 포도당을 만드는 과정입니다.",
  },
  {
    id: "science-5",
    category: "science",
    difficulty: "medium",
    question: "원소기호 'O'가 나타내는 원소는?",
    choices: ["금", "철", "산소", "질소"],
    answerIndex: 2,
    explanation: "원소기호 O는 산소(Oxygen)를 나타낸다.",
    hint: "우리가 숨 쉴 때 들이마시는 기체입니다.",
  },
  {
    id: "science-6",
    category: "science",
    difficulty: "medium",
    question: "빛은 진공에서 1초에 약 몇 km를 이동하는가?",
    choices: ["약 3만km", "약 300만km", "약 3000km", "약 30만km"],
    answerIndex: 3,
    explanation: "빛의 속도는 진공에서 초속 약 299,792km, 흔히 약 30만km/s로 쓴다.",
    hint: "1초에 지구를 약 7바퀴 반 도는 빠르기입니다.",
  },
  {
    id: "science-7",
    category: "science",
    difficulty: "hard",
    question: "인체에서 가장 넓은 면적을 차지하는 기관은?",
    choices: ["피부", "간", "폐", "대장"],
    answerIndex: 0,
    explanation: "피부는 인체에서 가장 넓은 면적을 차지하는 기관이다.",
    hint: "몸 전체를 감싸고 있는 기관을 떠올려보세요.",
  },
  {
    id: "science-8",
    category: "science",
    difficulty: "hard",
    question: "DNA의 이중나선 구조를 밝혀낸 과학자는?",
    choices: [
      "아인슈타인과 보어",
      "왓슨과 크릭",
      "뉴턴과 갈릴레이",
      "다윈과 멘델",
    ],
    answerIndex: 1,
    explanation: "제임스 왓슨과 프랜시스 크릭이 1953년 DNA의 이중나선 구조를 발표했다.",
    hint: "1953년에 발표된 이중나선 구조 논문의 저자들입니다.",
  },
  {
    id: "science-9",
    category: "science",
    difficulty: "medium",
    question: "태양계에서 가장 큰 행성은?",
    choices: ["토성", "지구", "목성", "화성"],
    answerIndex: 2,
    explanation: "목성은 태양계에서 가장 큰 행성으로, 지름이 지구의 약 11배다.",
    hint: "태양계 행성 중 지름이 지구의 약 11배입니다.",
  },
  {
    id: "science-10",
    category: "science",
    difficulty: "easy",
    question: "물이 어는 온도는 섭씨 몇 도인가?",
    choices: ["100도", "-10도", "10도", "0도"],
    answerIndex: 3,
    explanation: "표준 대기압에서 물의 어는점(빙점)은 섭씨 0도다.",
    hint: "섭씨 온도계의 기준점 중 하나입니다.",
  },

  // 지리 (geography)
  {
    id: "geography-1",
    category: "geography",
    difficulty: "easy",
    question: "대한민국의 수도는?",
    choices: ["서울", "부산", "인천", "대전"],
    answerIndex: 0,
    explanation: "서울은 대한민국의 수도이자 최대 도시다.",
    hint: "한강을 끼고 있는 대한민국 최대 도시입니다.",
  },
  {
    id: "geography-2",
    category: "geography",
    difficulty: "hard",
    question: "세계에서 영토 면적이 가장 작은 나라는?",
    choices: ["모나코", "바티칸 시국", "나우루", "산마리노"],
    answerIndex: 1,
    explanation: "바티칸 시국은 면적 약 0.44㎢로 세계에서 영토 면적이 가장 작은 주권국가다.",
    hint: "로마 시내에 있는 교황청 소재국입니다.",
  },
  {
    id: "geography-3",
    category: "geography",
    difficulty: "easy",
    question: "해발 고도 기준으로 세계에서 가장 높은 산은?",
    choices: ["킬리만자로산", "K2", "에베레스트산", "몽블랑"],
    answerIndex: 2,
    explanation: "에베레스트산은 해발 약 8,849m로 세계에서 가장 높은 산이다.",
    hint: "히말라야 산맥에 있는 산입니다.",
  },
  {
    id: "geography-4",
    category: "geography",
    difficulty: "medium",
    question: "대한민국에서 가장 큰 섬은?",
    choices: ["울릉도", "거제도", "강화도", "제주도"],
    answerIndex: 3,
    explanation: "제주도는 대한민국에서 면적이 가장 큰 섬이다.",
    hint: "한라산이 있는 남쪽의 화산섬입니다.",
  },
  {
    id: "geography-5",
    category: "geography",
    difficulty: "easy",
    question: "세계에서 가장 넓은 대륙은?",
    choices: ["아시아", "아프리카", "유럽", "북아메리카"],
    answerIndex: 0,
    explanation: "아시아는 지구 육지 면적의 약 30%를 차지하는 가장 넓은 대륙이다.",
    hint: "지구 육지 면적의 약 30%를 차지하는 대륙입니다.",
  },
  {
    id: "geography-6",
    category: "geography",
    difficulty: "medium",
    question: "사하라 사막이 위치한 대륙은?",
    choices: ["아시아", "아프리카", "호주", "남아메리카"],
    answerIndex: 1,
    explanation: "사하라 사막은 아프리카 대륙 북부에 위치한다.",
    hint: "나일강이 흐르는 대륙과 같습니다.",
  },
  {
    id: "geography-7",
    category: "geography",
    difficulty: "easy",
    question: "일본의 수도는?",
    choices: ["오사카", "교토", "도쿄", "삿포로"],
    answerIndex: 2,
    explanation: "도쿄는 일본의 수도이자 최대 도시다.",
    hint: "2020년 하계올림픽이 열린 도시입니다.",
  },
  {
    id: "geography-8",
    category: "geography",
    difficulty: "medium",
    question: "세계에서 가장 넓은 대양은?",
    choices: ["대서양", "인도양", "북극해", "태평양"],
    answerIndex: 3,
    explanation: "태평양은 지구에서 가장 넓고 깊은 대양이다.",
    hint: "아시아와 아메리카 대륙 사이에 있는 대양입니다.",
  },
  {
    id: "geography-9",
    category: "geography",
    difficulty: "hard",
    question: "미국의 수도는?",
    choices: ["워싱턴 D.C.", "뉴욕", "로스앤젤레스", "시카고"],
    answerIndex: 0,
    explanation: "미국의 수도는 워싱턴 D.C.이며, 뉴욕은 최대 도시이지만 수도는 아니다.",
    hint: "미국에서 가장 큰 도시인 뉴욕과는 다른 도시입니다.",
  },
  {
    id: "geography-10",
    category: "geography",
    difficulty: "medium",
    question: "한반도를 남북으로 가르는 군사 경계선을 부르는 이름은?",
    choices: ["국경선", "휴전선", "해안선", "등고선"],
    answerIndex: 1,
    explanation: "1953년 정전협정으로 설정된 군사분계선을 휴전선이라 부른다.",
    hint: "1953년 정전협정으로 그어진 선입니다.",
  },

  // 일반 상식 (general)
  {
    id: "general-1",
    category: "general",
    difficulty: "easy",
    question: "평년 기준 1년은 며칠인가?",
    choices: ["360일", "366일", "365일", "364일"],
    answerIndex: 2,
    explanation: "평년은 365일이며, 4년마다 돌아오는 윤년은 366일이다.",
    hint: "4년에 한 번 하루가 더 늘어나는 해와 비교해보세요.",
  },
  {
    id: "general-2",
    category: "general",
    difficulty: "easy",
    question: "하계 올림픽은 몇 년마다 열리는가?",
    choices: ["2년", "3년", "5년", "4년"],
    answerIndex: 3,
    explanation: "하계 올림픽과 동계 올림픽은 각각 4년 주기로 열리며, 서로 2년 간격으로 번갈아 개최된다.",
    hint: "동계 올림픽과 2년 간격으로 번갈아 열립니다.",
  },
  {
    id: "general-3",
    category: "general",
    difficulty: "easy",
    question: "무지개는 보통 몇 가지 색으로 이루어져 있다고 하는가?",
    choices: ["7가지", "5가지", "6가지", "8가지"],
    answerIndex: 0,
    explanation: "무지개는 흔히 빨주노초파남보 7가지 색으로 구분한다.",
    hint: "빨주노초파남보를 떠올려보세요.",
  },
  {
    id: "general-4",
    category: "general",
    difficulty: "easy",
    question: "하루는 몇 시간인가?",
    choices: ["12시간", "24시간", "48시간", "20시간"],
    answerIndex: 1,
    explanation: "하루는 지구 자전 주기를 기준으로 24시간이다.",
    hint: "지구가 한 바퀴 자전하는 데 걸리는 시간입니다.",
  },
  {
    id: "general-5",
    category: "general",
    difficulty: "hard",
    question: "표준 피아노 건반은 총 몇 개인가?",
    choices: ["76개", "100개", "88개", "64개"],
    answerIndex: 2,
    explanation: "표준 피아노는 흰 건반 52개와 검은 건반 36개, 총 88개의 건반으로 이루어져 있다.",
    hint: "흰 건반과 검은 건반을 모두 합한 개수입니다.",
  },
  {
    id: "general-6",
    category: "general",
    difficulty: "medium",
    question: "체스에서 가장 강력한(이동이 자유로운) 기물은?",
    choices: ["킹", "룩", "비숍", "퀸"],
    answerIndex: 3,
    explanation: "퀸은 가로·세로·대각선 모든 방향으로 원하는 만큼 이동할 수 있어 가장 강력한 기물로 꼽힌다.",
    hint: "가로, 세로, 대각선 모두 움직일 수 있는 기물입니다.",
  },
  {
    id: "general-7",
    category: "general",
    difficulty: "hard",
    question: "세계보건기구(WHO)의 본부가 위치한 도시는?",
    choices: ["제네바", "뉴욕", "파리", "런던"],
    answerIndex: 0,
    explanation: "세계보건기구(WHO) 본부는 스위스 제네바에 있다.",
    hint: "스위스에 위치한 도시입니다.",
  },
  {
    id: "general-8",
    category: "general",
    difficulty: "medium",
    question: "노벨상을 제정한 인물은?",
    choices: ["토마스 에디슨", "알프레드 노벨", "알버트 아인슈타인", "벤저민 프랭클린"],
    answerIndex: 1,
    explanation: "다이너마이트를 발명한 알프레드 노벨이 유언으로 재산을 기부해 노벨상을 제정했다.",
    hint: "다이너마이트를 발명한 인물입니다.",
  },
  {
    id: "general-9",
    category: "general",
    difficulty: "medium",
    question: "축구 경기에서 한 팀의 경기 출전 선수는 몇 명인가(골키퍼 포함)?",
    choices: ["10명", "9명", "11명", "12명"],
    answerIndex: 2,
    explanation: "축구는 골키퍼 1명을 포함해 한 팀 11명이 경기에 출전한다.",
    hint: "골키퍼를 포함한 숫자입니다.",
  },
  {
    id: "general-10",
    category: "general",
    difficulty: "medium",
    question: "커피의 원료가 되는 식물은?",
    choices: ["카카오나무", "차나무", "사탕수수", "커피나무"],
    answerIndex: 3,
    explanation: "커피콩은 커피나무 열매 속의 씨앗을 가공한 것이다.",
    hint: "열매 속 씨앗을 볶아서 만드는 음료의 원료 식물입니다.",
  },
];

const startScreenEl = document.getElementById("start-screen");
const modeGridEl = document.getElementById("mode-grid");
const categoryGridEl = document.getElementById("category-grid");
const startBtn = document.getElementById("start-btn");

const quizScreenEl = document.getElementById("quiz-screen");
const quizProgressEl = document.getElementById("quiz-progress");
const quizLiveScoreEl = document.getElementById("quiz-live-score");
const quizTimerEl = document.getElementById("quiz-timer");
const difficultyBadgeEl = document.getElementById("difficulty-badge");
const quizQuestionEl = document.getElementById("quiz-question");
const choicesEl = document.getElementById("choices");
const hintBtn = document.getElementById("hint-btn");
const hintTextEl = document.getElementById("hint-text");
const feedbackEl = document.getElementById("feedback");
const nextBtn = document.getElementById("next-btn");

const resultScreenEl = document.getElementById("result-screen");
const resultModeEl = document.getElementById("result-mode");
const resultPointsEl = document.getElementById("result-points");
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
const leaderboardEls = {
  full: document.getElementById("leaderboard-full"),
  category: document.getElementById("leaderboard-category"),
  speed: document.getElementById("leaderboard-speed"),
};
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

// 같은 40문제를 서로 다른 규칙으로 플레이하는 3가지 게임 모드.
// "category" 모드만 추가로 카테고리 선택이 필요하다.
const GAME_MODE_LABELS = {
  full: "전체 도전",
  category: "카테고리별",
  speed: "스피드 퀴즈",
};
const SPEED_MODE_SECONDS = SCORE_RULES.TIME_BONUS_WINDOW_SECONDS;

let selectedGameMode = null;
let selectedCategory = null;
let quizQuestions = [];
let currentIndex = 0;
let answered = false;
let isSpeedMode = false;
let timerInterval = null;
let timeRemaining = 0;
let quizStartTime = null;
let questionStartTime = null;
let hintUsed = false;
// Collected here so the step-3 result screen can use it without
// re-deriving anything.
const answers = [];

modeGridEl.addEventListener("click", (event) => {
  const card = event.target.closest(".mode-card");
  if (!card) return;

  for (const el of modeGridEl.querySelectorAll(".mode-card")) {
    el.classList.toggle("selected", el === card);
  }
  selectedGameMode = card.dataset.mode;
  selectedCategory = null;
  for (const el of categoryGridEl.querySelectorAll(".category-card")) {
    el.classList.remove("selected");
  }

  if (selectedGameMode === "category") {
    categoryGridEl.classList.remove("hidden");
    startBtn.disabled = true; // 카테고리를 마저 골라야 시작 가능
  } else {
    categoryGridEl.classList.add("hidden");
    startBtn.disabled = false;
  }
});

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
  isSpeedMode = selectedGameMode === "speed";
  quizQuestions =
    selectedGameMode === "category"
      ? QUESTIONS.filter((q) => q.category === selectedCategory)
      : QUESTIONS;
  currentIndex = 0;
  answers.length = 0;
  ScoreManager.reset();
  clearInterval(timerInterval);
  quizStartTime = Date.now();

  startScreenEl.classList.add("hidden");
  quizScreenEl.classList.remove("hidden");
  renderQuestion();
});

function renderQuestion() {
  const q = quizQuestions[currentIndex];
  answered = false;
  hintUsed = false;
  questionStartTime = Date.now();

  quizProgressEl.textContent = `문제 ${currentIndex + 1} / ${quizQuestions.length}`;
  quizLiveScoreEl.textContent = `점수 ${ScoreManager.total}점 · 연속 정답 ${ScoreManager.streak}`;
  difficultyBadgeEl.textContent = DIFFICULTY_LABELS[q.difficulty];
  difficultyBadgeEl.className = `difficulty-badge difficulty-${q.difficulty}`;
  quizQuestionEl.textContent = q.question;
  feedbackEl.textContent = "";
  feedbackEl.className = "feedback";
  nextBtn.disabled = true;
  nextBtn.textContent =
    currentIndex === quizQuestions.length - 1 ? "결과 보기" : "다음 문제";

  hintBtn.disabled = false;
  hintBtn.textContent = "힌트 보기";
  hintTextEl.textContent = "";
  hintTextEl.classList.add("hidden");

  choicesEl.innerHTML = "";
  q.choices.forEach((choiceText, index) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "choice-btn";
    btn.textContent = choiceText;
    btn.dataset.index = String(index);
    choicesEl.appendChild(btn);
  });

  clearInterval(timerInterval);
  if (isSpeedMode) {
    timeRemaining = SPEED_MODE_SECONDS;
    quizTimerEl.classList.remove("hidden");
    quizTimerEl.textContent = `남은 시간: ${timeRemaining}초`;
    timerInterval = setInterval(() => {
      timeRemaining -= 1;
      quizTimerEl.textContent = `남은 시간: ${Math.max(timeRemaining, 0)}초`;
      if (timeRemaining <= 0) {
        clearInterval(timerInterval);
        handleTimeout();
      }
    }, 1000);
  } else {
    quizTimerEl.classList.add("hidden");
  }
}

function handleTimeout() {
  if (answered) return;
  const q = quizQuestions[currentIndex];
  answered = true;
  hintBtn.disabled = true;

  const result = ScoreManager.recordAnswer({
    isCorrect: false,
    difficulty: q.difficulty,
    elapsedSeconds: SPEED_MODE_SECONDS,
    hintUsed,
  });

  answers.push({
    id: q.id,
    correct: false,
    selectedIndex: -1,
    hintUsed,
    pointsEarned: result.pointsEarned,
  });

  for (const choiceBtn of choicesEl.querySelectorAll(".choice-btn")) {
    choiceBtn.disabled = true;
    if (Number(choiceBtn.dataset.index) === q.answerIndex) {
      choiceBtn.classList.add("correct");
    }
  }

  feedbackEl.textContent = `시간 초과! 정답은 "${q.choices[q.answerIndex]}" 입니다. (연속 기록 초기화)`;
  feedbackEl.classList.add("incorrect");
  quizLiveScoreEl.textContent = `점수 ${ScoreManager.total}점 · 연속 정답 ${ScoreManager.streak}`;
  nextBtn.disabled = false;
}

hintBtn.addEventListener("click", () => {
  if (answered || hintUsed) return;
  const q = quizQuestions[currentIndex];
  hintUsed = true;
  hintTextEl.textContent = `힌트: ${q.hint}`;
  hintTextEl.classList.remove("hidden");
  hintBtn.disabled = true;
});

choicesEl.addEventListener("click", (event) => {
  const btn = event.target.closest(".choice-btn");
  if (!btn || answered) return;

  const q = quizQuestions[currentIndex];
  const selectedIndex = Number(btn.dataset.index);
  const isCorrect = selectedIndex === q.answerIndex;
  const elapsedSeconds = (Date.now() - questionStartTime) / 1000;
  answered = true;
  hintBtn.disabled = true;
  clearInterval(timerInterval);

  const result = ScoreManager.recordAnswer({
    isCorrect,
    difficulty: q.difficulty,
    elapsedSeconds,
    hintUsed,
  });

  answers.push({
    id: q.id,
    correct: isCorrect,
    selectedIndex,
    hintUsed,
    pointsEarned: result.pointsEarned,
  });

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
    ? `정답입니다! +${result.pointsEarned}점 (기본 ${result.basePoints} · 시간 +${result.timeBonus} · 노힌트 +${result.noHintBonus} · 콤보 +${result.comboBonus})`
    : `오답입니다. 정답은 "${q.choices[q.answerIndex]}" 입니다. (연속 기록 초기화)`;
  feedbackEl.classList.add(isCorrect ? "correct" : "incorrect");
  quizLiveScoreEl.textContent = `점수 ${ScoreManager.total}점 · 연속 정답 ${ScoreManager.streak}`;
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

  resultModeEl.textContent =
    selectedGameMode === "category"
      ? `모드: ${GAME_MODE_LABELS[selectedGameMode]} (${CATEGORY_LABELS[selectedCategory]})`
      : `모드: ${GAME_MODE_LABELS[selectedGameMode]}`;
  resultPointsEl.textContent = `게임 점수: ${ScoreManager.total}점`;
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
      const myAnswerLabel =
        answer.selectedIndex === -1
          ? "시간 초과(미응답)"
          : question.choices[answer.selectedIndex];
      li.innerHTML = `
        <div class="review-question">${question.question}</div>
        <div class="review-wrong">✗ 내 답: ${myAnswerLabel}</div>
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

// 게임모드(전체 도전/카테고리별/스피드 퀴즈)별로 문제 수와 시간 제한이
// 달라 점수를 직접 비교할 수 없으므로, 모드별로 따로 집계한다.
// mode가 없는 기록은 4-3단계(게임모드 도입) 이전에 저장된 것으로,
// 스피드 퀴즈는 그때 존재하지 않았으니 문항 수로 전체/카테고리를
// 구분해 추정한다.
function inferMode(record) {
  if (record.mode) return record.mode;
  return record.total === 40 ? "full" : "category";
}

function renderLeaderboard() {
  const rankings = loadRankings();

  for (const mode of ["full", "category", "speed"]) {
    const listEl = leaderboardEls[mode];
    listEl.innerHTML = "";

    const modeRankings = rankings
      .filter((record) => inferMode(record) === mode)
      .sort((a, b) => (b.points || 0) - (a.points || 0));

    if (modeRankings.length === 0) {
      const li = document.createElement("li");
      li.className = "leaderboard-empty";
      li.textContent = "아직 기록이 없습니다.";
      listEl.appendChild(li);
      continue;
    }

    for (const record of modeRankings) {
      const li = document.createElement("li");
      const pointsLabel =
        typeof record.points === "number" ? `${record.points}점 · ` : "";
      const categoryLabel =
        mode === "category" && record.category
          ? `[${CATEGORY_LABELS[record.category]}] `
          : "";
      li.textContent = `${categoryLabel}${record.name} — ${pointsLabel}${record.score} / ${record.total}`;
      listEl.appendChild(li);
    }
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
    points: ScoreManager.total,
    mode: selectedGameMode,
    category: selectedGameMode === "category" ? selectedCategory : null,
    playedAt: Date.now(),
  });
  saveRankings(rankings);

  nameEntryEl.classList.add("hidden");
  leaderboardSectionEl.classList.remove("hidden");
  renderLeaderboard();
});

replayBtn.addEventListener("click", () => {
  clearInterval(timerInterval);
  selectedGameMode = null;
  selectedCategory = null;
  startBtn.disabled = true;
  for (const el of modeGridEl.querySelectorAll(".mode-card")) {
    el.classList.remove("selected");
  }
  for (const el of categoryGridEl.querySelectorAll(".category-card")) {
    el.classList.remove("selected");
  }
  categoryGridEl.classList.add("hidden");

  resultScreenEl.classList.add("hidden");
  startScreenEl.classList.remove("hidden");
});
