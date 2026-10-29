// Created: 2026-10-29 10:31:45

// Demo data so a fresh browser doesn't show empty stats/leaderboard screens
// in class. Games are simulated with the real QUESTIONS and ScoreManager
// rules, and dated relative to today so the weekly/daily leaderboard
// filters always have records to show.
const SAMPLE_PLAYER = { name: "민지", avatar: "🦊" };
const SAMPLE_OTHER_PLAYERS = ["준호", "서연"];
const SAMPLE_GAME_COUNT = 15;
const SAMPLE_DAYS_SPAN = 13;
const SAMPLE_SEED = 20261029;
const SAMPLE_CORRECT_RATE = { easy: 0.9, medium: 0.72, hard: 0.5 };
const SAMPLE_HINT_RATE = 0.12;

// Seeded so every load produces the same sample set.
function createSampleRandom(seed) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

function sampleShuffle(array, random) {
  const copy = array.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// skill scales the per-difficulty correct rate, so later games trend upward.
function simulateSampleGame({ random, name, mode, category, skill, playedAt }) {
  let questions = QUESTIONS;
  if (mode === "category") questions = QUESTIONS.filter((q) => q.category === category);
  else if (mode === "speed") questions = sampleShuffle(QUESTIONS, random).slice(0, SPEED_MODE_QUESTION_COUNT);

  // A separate scorer so loading samples mid-quiz can't disturb the live game.
  const scorer = Object.create(ScoreManager);
  scorer.reset();
  const answerList = [];
  let maxCombo = 0;
  let hintCount = 0;
  let elapsedMs = 0;

  for (const q of questions) {
    const hintUsed = random() < SAMPLE_HINT_RATE;
    const seconds = 3 + random() * 13;
    const timedOut = mode === "speed" && seconds >= SPEED_MODE_SECONDS;
    const correctRate = Math.min(0.98, SAMPLE_CORRECT_RATE[q.difficulty] * skill + (hintUsed ? 0.1 : 0));
    const isCorrect = !timedOut && random() < correctRate;
    scorer.recordAnswer({ isCorrect, difficulty: q.difficulty, elapsedSeconds: seconds, hintUsed });
    maxCombo = Math.max(maxCombo, scorer.streak);
    if (hintUsed) hintCount += 1;
    elapsedMs += Math.round(seconds * 1000);
    answerList.push({ id: q.id, correct: isCorrect });
  }

  const correct = answerList.filter((a) => a.correct).length;
  return {
    id: `sample-${playedAt}`,
    name,
    mode,
    category: mode === "category" ? category : null,
    points: scorer.total,
    correct,
    total: answerList.length,
    accuracy: percentOf(correct, answerList.length),
    elapsedMs,
    maxCombo,
    hintCount,
    difficultyBreakdown: computeDifficultyBreakdown(answerList),
    categoryBreakdown: computeCategoryBreakdown(answerList),
    playedAt,
  };
}

// Returns data in the backup format, so it is loaded through the same
// validated path as a real backup (dataManager.restoreBackup).
function createSampleBackup() {
  const random = createSampleRandom(SAMPLE_SEED);
  const modes = Object.keys(GAME_MODE_LABELS);
  const categories = Object.keys(CATEGORY_LABELS);
  const now = new Date();
  const history = [];

  for (let i = 0; i < SAMPLE_GAME_COUNT; i += 1) {
    const progress = i / (SAMPLE_GAME_COUNT - 1);
    const daysAgo = Math.round(SAMPLE_DAYS_SPAN * (1 - progress));
    const scheduledAt = new Date(
      now.getFullYear(), now.getMonth(), now.getDate() - daysAgo,
      9 + Math.floor(random() * 10), Math.floor(random() * 60),
    ).getTime();
    // Today's games must not land later than the current time.
    const playedAt = Math.min(scheduledAt, now.getTime() - (SAMPLE_GAME_COUNT - i) * 60000);
    const isGuestGame = i % 5 === 4;
    history.push(
      simulateSampleGame({
        random,
        name: isGuestGame ? SAMPLE_OTHER_PLAYERS[Math.floor(i / 5) % SAMPLE_OTHER_PLAYERS.length] : SAMPLE_PLAYER.name,
        mode: modes[i % modes.length],
        category: categories[Math.floor(random() * categories.length)],
        skill: 0.8 + 0.25 * progress,
        playedAt,
      }),
    );
  }

  return {
    format: BACKUP_FORMAT,
    version: 1,
    exportedAt: now.getTime(),
    profile: {
      ...SAMPLE_PLAYER,
      lifetimePoints: history.reduce((sum, record) => sum + record.points, 0),
      joinedAt: history[0].playedAt,
    },
    history,
    rankings: history.map((record) => dataManager.toRankingRecord(record)).reverse(),
  };
}
