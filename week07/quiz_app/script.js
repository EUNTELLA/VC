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
const comboIndicatorEl = document.getElementById("combo-indicator");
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
const resultCorrectEl = document.getElementById("result-correct");
const resultAccuracyEl = document.getElementById("result-accuracy");
const resultTimeEl = document.getElementById("result-time");
const resultGradeEl = document.getElementById("result-grade");
const resultSummaryEl = document.getElementById("result-summary");
const categoryBreakdownEl = document.getElementById("category-breakdown");
const reviewSectionEl = document.getElementById("review-section");
const reviewListEl = document.getElementById("review-list");
const saveNoticeEl = document.getElementById("save-notice");
const restartBtn = document.getElementById("restart-btn");
const shareBtn = document.getElementById("share-btn");
const rankCheckBtn = document.getElementById("rank-check-btn");
const toastEl = document.getElementById("toast");

const leaderboardBtn = document.getElementById("leaderboard-btn");
const leaderboardModalEl = document.getElementById("leaderboard-modal");
const lbModeSelect = document.getElementById("lb-mode");
const lbPeriodSelect = document.getElementById("lb-period");
const lbCategorySelect = document.getElementById("lb-category");
const lbBodyEl = document.getElementById("lb-body");
const lbEmptyEl = document.getElementById("lb-empty");
const personalBestTitleEl = document.getElementById("personal-best-title");
const personalBestEl = document.getElementById("personal-best");

const statsBtn = document.getElementById("stats-btn");
const statsModalEl = document.getElementById("stats-modal");
const statsLegacyNoteEl = document.getElementById("stats-legacy-note");
const statsTilesEl = document.getElementById("stats-tiles");
const statsLevelEl = document.getElementById("stats-level");
const statsXpEl = document.getElementById("stats-xp");
const statsXpBarEl = document.getElementById("stats-xp-bar");
const statsXpNextEl = document.getElementById("stats-xp-next");
const statsCategoryBarsEl = document.getElementById("stats-category-bars");
const statsDifficultyBarsEl = document.getElementById("stats-difficulty-bars");
const statsTrendEl = document.getElementById("stats-trend");
const statsTrendEmptyEl = document.getElementById("stats-trend-empty");

const profileBtn = document.getElementById("profile-btn");
const profileModalEl = document.getElementById("profile-modal");
const profileAvatarPreviewEl = document.getElementById("profile-avatar-preview");
const profileNameInput = document.getElementById("profile-name-input");
const profileMetaEl = document.getElementById("profile-meta");
const avatarGridEl = document.getElementById("avatar-grid");
const profileSummaryEl = document.getElementById("profile-summary");
const profileSaveBtn = document.getElementById("profile-save-btn");
const backupBtn = document.getElementById("backup-btn");
const restoreBtn = document.getElementById("restore-btn");
const restoreInput = document.getElementById("restore-input");
const resetBtn = document.getElementById("reset-btn");
const sampleDataBtn = document.getElementById("sample-data-btn");
const profileMsgEl = document.getElementById("profile-msg");

const teacherBtn = document.getElementById("teacher-btn");
const teacherPinModalEl = document.getElementById("teacher-pin-modal");
const teacherPinInput = document.getElementById("teacher-pin-input");
const teacherPinSubmitBtn = document.getElementById("teacher-pin-submit-btn");
const teacherPinErrorEl = document.getElementById("teacher-pin-error");
const teacherModalEl = document.getElementById("teacher-modal");
const teacherSummaryEl = document.getElementById("teacher-summary");
const teacherTabsEl = document.getElementById("teacher-tabs");
const teacherPanelEls = {
  import: document.getElementById("teacher-import"),
  roster: document.getElementById("teacher-roster"),
  compare: document.getElementById("teacher-compare"),
  report: document.getElementById("teacher-report"),
};

const modalEls = [leaderboardModalEl, statsModalEl, profileModalEl, teacherPinModalEl, teacherModalEl];

const MEDALS = ["🥇", "🥈", "🥉"];
const TOAST_DURATION_MS = 2500;
const ACHIEVEMENT_ACCURACY_PERCENT = 90;
const ACHIEVEMENT_COMBO = 10;

// 게임 결과 저장/통계 집계는 모두 data-manager.js의 dataManager를
// 통해서만 이루어진다 — script.js는 localStorage를 직접 건드리지 않는다.

// 점수 구간별 등급 문구. 백분율(0~100) 기준.
function gradeMessage(percent) {
  if (percent >= 90) return "상식왕 🏆";
  if (percent >= 70) return "우수 👍";
  if (percent >= 50) return "보통 📚";
  return "분발 💪";
}

// 정답 기록 목록에서 카테고리별 정답/전체 문항 수를 집계한다. 결과
// 화면의 카테고리별 정답 수 표시와, 자동 저장되는 기록의
// categoryBreakdown(통계 대시보드가 카테고리별 정답률을 집계할 때 씀)
// 양쪽에서 재사용한다.
function computeCategoryBreakdown(answerList) {
  const byCategory = {};
  for (const answer of answerList) {
    const question = QUESTIONS.find((q) => q.id === answer.id);
    const category = question.category;
    if (!byCategory[category]) byCategory[category] = { correct: 0, total: 0 };
    byCategory[category].total += 1;
    if (answer.correct) byCategory[category].correct += 1;
  }
  return byCategory;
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
// Speed mode's per-question time limit is independent of
// SCORE_RULES.TIME_BONUS_WINDOW_SECONDS (the "answer fast" scoring bonus
// that applies in every mode) — conflating the two made the 10s score
// bonus window double as the speed-mode countdown, which isn't correct.
const SPEED_MODE_SECONDS = 15;
const SPEED_MODE_QUESTION_COUNT = 20;
const COMBO_DISPLAY_THRESHOLD = 3;

function shuffledCopy(array) {
  const copy = array.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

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
let maxStreakThisGame = 0;
// Collected here so the step-3 result screen can use it without
// re-deriving anything.
const answers = [];

let speedTimerPaused = false;
let lastShareText = "";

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
  if (selectedGameMode === "category") {
    quizQuestions = QUESTIONS.filter((q) => q.category === selectedCategory);
  } else if (selectedGameMode === "speed") {
    quizQuestions = shuffledCopy(QUESTIONS).slice(0, SPEED_MODE_QUESTION_COUNT);
  } else {
    quizQuestions = shuffledCopy(QUESTIONS);
  }
  currentIndex = 0;
  answers.length = 0;
  maxStreakThisGame = 0;
  ScoreManager.reset();
  clearInterval(timerInterval);
  quizStartTime = Date.now();

  startScreenEl.classList.add("hidden");
  quizScreenEl.classList.remove("hidden");
  renderQuestion();
});

// 점수/연속 정답 표시를 한곳에서 갱신. 연속 정답이 콤보 기준(3회)
// 이상이면 상단에 "🔥 N연속" 표시를 추가로 띄운다.
function updateScoreHeader() {
  quizLiveScoreEl.textContent = `점수 ${ScoreManager.total}점 · 연속 정답 ${ScoreManager.streak}`;
  if (ScoreManager.streak >= COMBO_DISPLAY_THRESHOLD) {
    comboIndicatorEl.textContent = `🔥 ${ScoreManager.streak}연속`;
    comboIndicatorEl.classList.remove("hidden");
  } else {
    comboIndicatorEl.classList.add("hidden");
  }
}

function renderQuestion() {
  const q = quizQuestions[currentIndex];
  answered = false;
  hintUsed = false;
  questionStartTime = Date.now();

  quizProgressEl.textContent = `문제 ${currentIndex + 1} / ${quizQuestions.length}`;
  updateScoreHeader();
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
  quizTimerEl.classList.remove("warning");
  if (isSpeedMode) {
    timeRemaining = SPEED_MODE_SECONDS;
    quizTimerEl.classList.remove("hidden");
    quizTimerEl.textContent = `남은 시간: ${timeRemaining}초`;
    startSpeedCountdown();
  } else {
    quizTimerEl.classList.add("hidden");
  }
}

// renderQuestion()이 새 문제마다 처음 호출하고, 모달을 닫을 때
// resumeSpeedTimerIfNeeded()가 남은 시간 그대로 재호출한다.
function startSpeedCountdown() {
  clearInterval(timerInterval);
  timerInterval = setInterval(() => {
    timeRemaining -= 1;
    quizTimerEl.textContent = `남은 시간: ${Math.max(timeRemaining, 0)}초`;
    quizTimerEl.classList.toggle("warning", timeRemaining <= 5 && timeRemaining > 0);
    if (timeRemaining <= 0) {
      clearInterval(timerInterval);
      handleTimeout();
    }
  }, 1000);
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
    timeBonus: result.timeBonus,
    pointsEarned: result.pointsEarned,
  });

  for (const choiceBtn of choicesEl.querySelectorAll(".choice-btn")) {
    choiceBtn.disabled = true;
    if (Number(choiceBtn.dataset.index) === q.answerIndex) {
      choiceBtn.classList.add("correct");
    }
  }

  feedbackEl.textContent = `시간 초과! 정답은 "${q.choices[q.answerIndex]}" 입니다. 해설: ${q.explanation} (연속 기록 초기화)`;
  feedbackEl.classList.add("incorrect");
  updateScoreHeader();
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
    timeBonus: result.timeBonus,
    pointsEarned: result.pointsEarned,
  });
  maxStreakThisGame = Math.max(maxStreakThisGame, ScoreManager.streak);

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
  updateScoreHeader();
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

function computeDifficultyBreakdown(answerList) {
  const byDifficulty = {};
  for (const answer of answerList) {
    const { difficulty } = QUESTIONS.find((q) => q.id === answer.id);
    if (!byDifficulty[difficulty]) byDifficulty[difficulty] = { correct: 0, total: 0 };
    byDifficulty[difficulty].total += 1;
    if (answer.correct) byDifficulty[difficulty].correct += 1;
  }
  return byDifficulty;
}

function formatDate(timestamp) {
  return timestamp ? new Date(timestamp).toLocaleDateString("ko-KR") : "-";
}

function formatDateTime(timestamp) {
  return timestamp ? new Date(timestamp).toLocaleString("ko-KR") : "-";
}

function modeDescription(mode, category) {
  return mode === "category" && category
    ? `${GAME_MODE_LABELS[mode]} (${CATEGORY_LABELS[category]})`
    : GAME_MODE_LABELS[mode];
}

let toastTimeout = null;

function showToast(message) {
  clearTimeout(toastTimeout);
  toastEl.textContent = message;
  toastEl.classList.remove("hidden");
  toastTimeout = setTimeout(() => toastEl.classList.add("hidden"), TOAST_DURATION_MS);
}

function earnedAchievements({ percent, total, maxCombo }) {
  const achievements = [];
  if (total > 0 && percent === 100) achievements.push("만점 💯");
  else if (percent >= ACHIEVEMENT_ACCURACY_PERCENT) achievements.push(`정답률 ${ACHIEVEMENT_ACCURACY_PERCENT}% 이상 🎯`);
  if (maxCombo >= ACHIEVEMENT_COMBO) achievements.push(`${ACHIEVEMENT_COMBO}연속 정답 🔥`);
  return achievements;
}

function showResultScreen() {
  const total = answers.length;
  const correct = answers.filter((a) => a.correct).length;
  const percent = total === 0 ? 0 : Math.round((correct / total) * 100);
  const elapsedMs = Date.now() - quizStartTime;

  resultModeEl.textContent = `모드: ${modeDescription(selectedGameMode, selectedCategory)}`;
  resultPointsEl.textContent = `${ScoreManager.total}점`;
  resultCorrectEl.textContent = `${correct} / ${total}`;
  resultAccuracyEl.textContent = `${percent}%`;
  resultGradeEl.textContent = gradeMessage(percent);
  resultTimeEl.textContent = `소요시간: ${formatElapsed(elapsedMs)}`;

  const totalTimeBonus = answers.reduce((sum, a) => sum + (a.timeBonus || 0), 0);
  const hintUsedCount = answers.filter((a) => a.hintUsed).length;
  resultSummaryEl.textContent = `최고 콤보: ${maxStreakThisGame}연속 · 시간 보너스 합계: ${totalTimeBonus}점 · 힌트 사용: ${hintUsedCount}회`;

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

  const byCategory = computeCategoryBreakdown(answers);
  categoryBreakdownEl.innerHTML = "";
  for (const [category, stats] of Object.entries(byCategory)) {
    const li = document.createElement("li");
    li.textContent = `${CATEGORY_LABELS[category]} ${stats.correct}/${stats.total}`;
    categoryBreakdownEl.appendChild(li);
  }

  // 게임이 끝나는 즉시 프로필 이름으로 자동 저장한다 — 이름은 프로필에서 변경.
  const record = dataManager.saveGameResult({
    mode: selectedGameMode,
    category: selectedCategory,
    points: ScoreManager.total,
    correct,
    total,
    elapsedMs,
    maxCombo: maxStreakThisGame,
    hintCount: hintUsedCount,
    difficultyBreakdown: computeDifficultyBreakdown(answers),
    categoryBreakdown: byCategory,
  });
  saveNoticeEl.textContent = `"${record.name}" 님으로 결과가 자동 저장되었습니다. (이름은 프로필에서 변경 가능)`;

  const categoryShareText = Object.entries(byCategory)
    .map(([category, stats]) => `${CATEGORY_LABELS[category]} ${stats.correct}/${stats.total}`)
    .join(" · ");
  lastShareText = [
    `[퀴즈 마스터] ${modeDescription(selectedGameMode, selectedCategory)}`,
    `점수 ${ScoreManager.total}점 · 정답 ${correct}/${total} (${percent}%) · ${formatElapsed(elapsedMs)}`,
    categoryShareText,
  ].join("\n");

  resultScreenEl.classList.remove("hidden");

  const achievements = earnedAchievements({ percent, total, maxCombo: maxStreakThisGame });
  if (achievements.length > 0) showToast(`🏆 업적 달성! ${achievements.join(" · ")}`);
}

restartBtn.addEventListener("click", () => {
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

shareBtn.addEventListener("click", () => {
  if (!navigator.clipboard) {
    showToast("이 브라우저에서는 복사를 지원하지 않습니다");
    return;
  }
  navigator.clipboard
    .writeText(lastShareText)
    .then(() => showToast("결과가 복사되었습니다"))
    .catch(() => showToast("복사하지 못했습니다. 다시 시도해 주세요"));
});

rankCheckBtn.addEventListener("click", () => openLeaderboard(selectedGameMode, selectedCategory));

// ---- Modals ----

// 모달은 게임 화면 위에 뜬다. 스피드 퀴즈 도중 열면 카운트다운을 멈추고,
// 닫으면 남은 시간부터 이어서 진행한다(startSpeedCountdown() 재사용).
function openModalEl() {
  return modalEls.find((el) => !el.classList.contains("hidden")) || null;
}

function pauseSpeedTimerIfNeeded() {
  if (isSpeedMode && !quizScreenEl.classList.contains("hidden") && !answered) {
    clearInterval(timerInterval);
    speedTimerPaused = true;
  }
}

function resumeSpeedTimerIfNeeded() {
  if (speedTimerPaused && !answered) startSpeedCountdown();
  speedTimerPaused = false;
}

// Switching from one modal to another (e.g. teacher PIN → teacher screen)
// keeps the timer paused instead of resuming it in between.
function openModal(modalEl) {
  const current = openModalEl();
  if (current) current.classList.add("hidden");
  else pauseSpeedTimerIfNeeded();
  modalEl.classList.remove("hidden");
  document.body.classList.add("modal-open");
}

function closeModal() {
  const current = openModalEl();
  if (!current) return;
  current.classList.add("hidden");
  document.body.classList.remove("modal-open");
  resumeSpeedTimerIfNeeded();
}

for (const modalEl of modalEls) {
  modalEl.addEventListener("click", (event) => {
    if (event.target === modalEl || event.target.closest(".modal-close")) closeModal();
  });
}

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeModal();
});

// ---- Leaderboard ----

function renderLeaderboard() {
  const mode = lbModeSelect.value;
  const isCategoryMode = mode === "category";
  lbCategorySelect.disabled = !isCategoryMode;
  const category = isCategoryMode ? lbCategorySelect.value : "all";
  const entries = dataManager.getLeaderboard(lbPeriodSelect.value, { mode, category });

  lbBodyEl.innerHTML = "";
  entries.forEach((entry, index) => {
    const row = document.createElement("tr");
    if (index < MEDALS.length) row.className = "top-rank";
    const playerLabel =
      isCategoryMode && category === "all" && entry.category
        ? `[${CATEGORY_LABELS[entry.category]}] ${entry.name}`
        : entry.name;
    const cells = [
      MEDALS[index] || String(index + 1),
      playerLabel,
      `${entry.points}점`,
      `${entry.accuracy}%`,
      formatDate(entry.playedAt),
    ];
    for (const text of cells) {
      const cell = document.createElement("td");
      cell.textContent = text;
      row.appendChild(cell);
    }
    lbBodyEl.appendChild(row);
  });
  lbEmptyEl.classList.toggle("hidden", entries.length > 0);

  const best = dataManager.getPersonalBest(mode);
  personalBestTitleEl.textContent = `개인 최고 기록 (${GAME_MODE_LABELS[mode]})`;
  personalBestEl.textContent = best
    ? `${best.name} · ${best.points}점 · ${best.correct}/${best.total} (${best.accuracy}%) · ${formatDate(best.playedAt)}`
    : "아직 기록이 없습니다";
}

function openLeaderboard(mode, category) {
  if (mode) lbModeSelect.value = mode;
  if (category) lbCategorySelect.value = category;
  renderLeaderboard();
  openModal(leaderboardModalEl);
}

for (const select of [lbModeSelect, lbPeriodSelect, lbCategorySelect]) {
  select.addEventListener("change", renderLeaderboard);
}

leaderboardBtn.addEventListener("click", () => openLeaderboard());

// ---- Stats dashboard ----

function renderStatTiles(containerEl, tiles) {
  containerEl.innerHTML = "";
  for (const [label, value] of tiles) {
    const tile = document.createElement("div");
    tile.className = "stat-tile";
    const valueEl = document.createElement("span");
    valueEl.className = "stat-tile-value";
    valueEl.textContent = value;
    const labelEl = document.createElement("span");
    labelEl.className = "stat-tile-label";
    labelEl.textContent = label;
    tile.append(valueEl, labelEl);
    containerEl.appendChild(tile);
  }
}

// labels: { key: 한국어 라벨 }. 기록이 없는 항목도 0% · 0/0으로 표시한다.
function renderBarList(listEl, labels, statsByKey) {
  listEl.innerHTML = "";
  for (const [key, label] of Object.entries(labels)) {
    const { correct = 0, total = 0, accuracy = 0 } = statsByKey[key] || {};
    const li = document.createElement("li");
    li.className = "bar-item";
    li.innerHTML = `
      <div class="bar-row">
        <span class="bar-label"></span>
        <div class="bar-track"><div class="bar-fill"></div></div>
        <span class="bar-value"></span>
      </div>
      <p class="bar-detail"></p>
    `;
    li.querySelector(".bar-label").textContent = label;
    li.querySelector(".bar-fill").style.width = `${accuracy}%`;
    li.querySelector(".bar-value").textContent = `${accuracy}%`;
    li.querySelector(".bar-detail").textContent = `${correct}/${total}`;
    listEl.appendChild(li);
  }
}

function renderTrendChart(games) {
  statsTrendEl.innerHTML = "";
  statsTrendEmptyEl.classList.toggle("hidden", games.length > 0);
  statsTrendEl.classList.toggle("hidden", games.length === 0);
  const maxPoints = Math.max(1, ...games.map((game) => game.points || 0));
  for (const game of games) {
    const column = document.createElement("div");
    column.className = "trend-column";
    const bar = document.createElement("div");
    bar.className = "trend-bar";
    bar.tabIndex = 0;
    bar.style.height = `${Math.round(((game.points || 0) / maxPoints) * 100)}%`;
    const tip = `${game.points || 0}점 · ${formatDate(game.playedAt)}`;
    bar.dataset.tip = tip;
    bar.setAttribute("aria-label", tip);
    column.appendChild(bar);
    statsTrendEl.appendChild(column);
  }
}

function renderStatsDashboard() {
  const stats = dataManager.getStatistics();
  statsLegacyNoteEl.classList.toggle("hidden", !stats.isLegacy || stats.totalGames === 0);

  renderStatTiles(statsTilesEl, [
    ["총 게임 수", `${stats.totalGames}회`],
    ["총 점수", `${stats.totalPoints}점`],
    ["평균 점수", `${stats.averagePoints}점`],
    ["총 문제 수", `${stats.totalQuestions}개`],
    ["정답 수", `${stats.totalCorrect}개`],
    ["평균 정답률", `${stats.accuracy}%`],
  ]);

  statsLevelEl.textContent = `Lv.${stats.level}`;
  statsXpEl.textContent = `${stats.xp} XP`;
  statsXpBarEl.style.width = `${Math.round((stats.xpIntoLevel / stats.xpPerLevel) * 100)}%`;
  statsXpNextEl.textContent = `다음 레벨까지 ${stats.xpToNextLevel} XP (${stats.xpIntoLevel}/${stats.xpPerLevel})`;

  renderBarList(statsCategoryBarsEl, CATEGORY_LABELS, stats.categoryStats);
  renderBarList(statsDifficultyBarsEl, DIFFICULTY_LABELS, stats.difficultyStats);
  renderTrendChart(stats.recentGames);
}

statsBtn.addEventListener("click", () => {
  renderStatsDashboard();
  openModal(statsModalEl);
});

// ---- Profile ----

// 아바타는 이미지 없이 이모지만 쓴다. 5열 2행 격자로 배치.
const AVATARS = ["😀", "😎", "🤓", "🦊", "🐯", "🐼", "🐸", "🦄", "🚀", "🌟"];
let pendingAvatar = null;

function showProfileMessage(message, isError) {
  profileMsgEl.textContent = message;
  profileMsgEl.classList.toggle("error", Boolean(isError));
  profileMsgEl.classList.remove("hidden");
}

function renderAvatarGrid() {
  avatarGridEl.innerHTML = "";
  for (const avatar of AVATARS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "avatar-option";
    btn.textContent = avatar;
    btn.dataset.avatar = avatar;
    btn.setAttribute("aria-label", `아바타 ${avatar}`);
    btn.classList.toggle("selected", avatar === pendingAvatar);
    avatarGridEl.appendChild(btn);
  }
  profileAvatarPreviewEl.textContent = pendingAvatar;
}

function renderProfile() {
  const profile = dataManager.getProfile();
  const stats = dataManager.getStatistics();
  pendingAvatar = profile.avatar;
  profileNameInput.value = profile.name;
  profileMetaEl.textContent = `Lv.${stats.level} · ${stats.xp} XP · 가입일 ${formatDate(profile.joinedAt)}`;
  renderAvatarGrid();
  renderStatTiles(profileSummaryEl, [
    ["총 게임 횟수", `${stats.totalGames}회`],
    ["총 점수", `${stats.totalPoints}점`],
    ["평균 정답률", `${stats.accuracy}%`],
  ]);
}

// Restoring or resetting changes everything the modals show, so whichever
// views are built from stored data are redrawn right away.
function refreshDataViews() {
  renderProfile();
  if (!statsModalEl.classList.contains("hidden")) renderStatsDashboard();
  if (!leaderboardModalEl.classList.contains("hidden")) renderLeaderboard();
}

avatarGridEl.addEventListener("click", (event) => {
  const btn = event.target.closest(".avatar-option");
  if (!btn) return;
  pendingAvatar = btn.dataset.avatar;
  renderAvatarGrid();
});

profileSaveBtn.addEventListener("click", () => {
  const profile = dataManager.saveProfile({ name: profileNameInput.value, avatar: pendingAvatar });
  renderProfile();
  showProfileMessage(`"${profile.name}" 이름으로 저장되었습니다. 다음 게임부터 이 이름으로 기록돼요.`);
});

backupBtn.addEventListener("click", () => {
  const backup = dataManager.createBackup();
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const now = new Date();
  const dateLabel = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  link.href = url;
  link.download = `quiz-backup-${dateLabel}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  showProfileMessage("백업 파일을 내려받았습니다.");
});

restoreBtn.addEventListener("click", () => restoreInput.click());

restoreInput.addEventListener("change", () => {
  const file = restoreInput.files[0];
  restoreInput.value = "";
  if (!file) return;
  file
    .text()
    .then((text) => {
      let data = null;
      try {
        data = JSON.parse(text);
      } catch {
        data = null;
      }
      if (!dataManager.restoreBackup(data)) {
        showProfileMessage("올바른 백업 파일이 아닙니다", true);
        return;
      }
      refreshDataViews();
      showProfileMessage("데이터를 복원했습니다.");
    })
    .catch(() => showProfileMessage("파일을 읽지 못했습니다", true));
});

resetBtn.addEventListener("click", () => {
  if (!confirm("정말 삭제하시겠습니까? 모든 기록이 사라집니다")) return;
  dataManager.clearAllData();
  refreshDataViews();
  showProfileMessage("모든 데이터를 삭제했습니다.");
});

sampleDataBtn.addEventListener("click", () => {
  if (!confirm("현재 기록을 샘플 데이터(15게임)로 바꿉니다. 기존 기록은 사라집니다. 계속할까요?")) return;
  dataManager.restoreBackup(createSampleBackup());
  refreshDataViews();
  showProfileMessage("샘플 데이터를 불러왔습니다. 통계와 순위표에서 확인해 보세요.");
});

profileBtn.addEventListener("click", () => {
  profileMsgEl.classList.add("hidden");
  renderProfile();
  openModal(profileModalEl);
});

// ---- Teacher mode ----

// Each teacher tab registers its renderer here; tabs without one keep the
// "준비 중입니다." placeholder from index.html.
const teacherTabRenderers = {};
let selectedTeacherTab = "import";

function renderTeacherSummary() {
  const records = dataManager.getTeacherRecords();
  const studentCount = dataManager.getTeacherStudentNames().length;
  teacherSummaryEl.textContent = `학생 ${studentCount}명 · 기록 ${records.length}건 · 마지막 가져오기 ${formatDateTime(dataManager.getTeacherLastImportAt())}`;
}

function renderTeacherScreen() {
  renderTeacherSummary();
  for (const [tab, panelEl] of Object.entries(teacherPanelEls)) {
    panelEl.classList.toggle("hidden", tab !== selectedTeacherTab);
  }
  for (const tabBtn of teacherTabsEl.querySelectorAll(".teacher-tab")) {
    tabBtn.classList.toggle("selected", tabBtn.dataset.teacherTab === selectedTeacherTab);
  }
  const render = teacherTabRenderers[selectedTeacherTab];
  if (render) render(teacherPanelEls[selectedTeacherTab]);
}

teacherBtn.addEventListener("click", () => {
  teacherPinInput.value = "";
  teacherPinErrorEl.classList.add("hidden");
  openModal(teacherPinModalEl);
  teacherPinInput.focus();
});

function submitTeacherPin() {
  if (!dataManager.checkTeacherPin(teacherPinInput.value.trim())) {
    teacherPinErrorEl.classList.remove("hidden");
    return;
  }
  renderTeacherScreen();
  openModal(teacherModalEl);
}

teacherPinSubmitBtn.addEventListener("click", submitTeacherPin);
teacherPinInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") submitTeacherPin();
});

teacherTabsEl.addEventListener("click", (event) => {
  const tabBtn = event.target.closest(".teacher-tab");
  if (!tabBtn) return;
  selectedTeacherTab = tabBtn.dataset.teacherTab;
  renderTeacherScreen();
});
