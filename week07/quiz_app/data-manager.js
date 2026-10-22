// Created: 2026-10-22 11:35:15

// Centralizes all localStorage-backed persistence for the quiz app —
// game-result rankings and the player's saved profile. script.js (game
// logic) and the stats dashboard / profile / leaderboard screens all go
// through this object instead of touching localStorage directly, so the
// storage format only needs to change in one place.
const RANKINGS_STORAGE_KEY = "week07_quiz_rankings";
const PROFILE_STORAGE_KEY = "week07_quiz_profile";
const MAX_STORED_GAMES = 100;
// Students play on their own devices, so the teacher keeps imported
// records under a separate key instead of mixing them into this device's
// own rankings. No MAX_STORED_GAMES cap: a whole class easily exceeds 100.
const TEACHER_RECORDS_STORAGE_KEY = "week07_quiz_teacher_records";
const TEACHER_PIN_STORAGE_KEY = "week07_quiz_teacher_pin";
const TEACHER_LAST_IMPORT_STORAGE_KEY = "week07_quiz_teacher_last_import";
const DEFAULT_TEACHER_PIN = "0000";

const LocalDataManager = {
  _loadRankings() {
    const raw = localStorage.getItem(RANKINGS_STORAGE_KEY);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },

  _saveRankings(rankings) {
    localStorage.setItem(RANKINGS_STORAGE_KEY, JSON.stringify(rankings));
  },

  _createId() {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  },

  // mode가 없는 기록은 4-3단계(게임모드 도입) 이전에 저장된 것. 스피드
  // 퀴즈는 그때 존재하지 않았으므로 문항 수(40이면 전체 도전, 아니면
  // 카테고리별)로만 추정해도 충분하다.
  inferMode(record) {
    if (record.mode) return record.mode;
    return record.total === 40 ? "full" : "category";
  },

  getAllRankings() {
    return this._loadRankings();
  },

  // 게임 한 판이 끝날 때 호출해 자동 저장한다. id/playedAt을 채우고,
  // 최근 MAX_STORED_GAMES판만 남기고 오래된 기록은 버린다.
  recordGameResult({ name, score, total, points, mode, category, categoryBreakdown, playedAt }) {
    const rankings = this._loadRankings();
    const record = {
      id: this._createId(),
      name: name || "익명",
      score,
      total,
      points: typeof points === "number" ? points : 0,
      mode,
      category: mode === "category" ? category : null,
      categoryBreakdown: categoryBreakdown || {},
      playedAt: playedAt || Date.now(),
    };

    rankings.push(record);
    rankings.sort((a, b) => (b.playedAt || 0) - (a.playedAt || 0));
    this._saveRankings(rankings.slice(0, MAX_STORED_GAMES));

    return record;
  },

  // 순위표(리더보드)용: 모드별로 필터링해 점수 내림차순 정렬.
  getLeaderboard(mode) {
    return this._loadRankings()
      .filter((record) => this.inferMode(record) === mode)
      .sort((a, b) => (b.points || 0) - (a.points || 0));
  },

  getRecentGames(limit = 10) {
    return this._loadRankings()
      .slice()
      .sort((a, b) => (b.playedAt || 0) - (a.playedAt || 0))
      .slice(0, limit);
  },

  // 대시보드/프로필 화면이 공용으로 쓰는 집계 로직. records를 생략하면
  // 전체 기록을 집계한다.
  aggregateStats(records) {
    const list = records || this._loadRankings();
    const stats = {
      totalGames: list.length,
      totalCorrect: 0,
      totalQuestions: 0,
      bestPointsByMode: {},
      categoryStats: {},
    };

    for (const record of list) {
      stats.totalCorrect += record.score || 0;
      stats.totalQuestions += record.total || 0;

      const mode = this.inferMode(record);
      const points = typeof record.points === "number" ? record.points : 0;
      if (stats.bestPointsByMode[mode] === undefined || points > stats.bestPointsByMode[mode]) {
        stats.bestPointsByMode[mode] = points;
      }

      if (record.categoryBreakdown) {
        for (const [category, catStats] of Object.entries(record.categoryBreakdown)) {
          if (!stats.categoryStats[category]) {
            stats.categoryStats[category] = { correct: 0, total: 0 };
          }
          stats.categoryStats[category].correct += catStats.correct;
          stats.categoryStats[category].total += catStats.total;
        }
      }
    }

    return stats;
  },

  // 통계 대시보드용: 전체 기록 집계.
  getStatsOverview() {
    return this.aggregateStats(this._loadRankings());
  },

  // 프로필 화면용: 특정 닉네임 소속 기록만 집계.
  getPersonalStats(name) {
    if (!name) return this.aggregateStats([]);
    return this.aggregateStats(this._loadRankings().filter((record) => record.name === name));
  },

  getProfile() {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return { name: "" };
    try {
      const parsed = JSON.parse(raw);
      return { name: typeof parsed.name === "string" ? parsed.name : "" };
    } catch {
      return { name: "" };
    }
  },

  saveProfile(name) {
    const profile = { name: (name || "").trim() };
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
    return profile;
  },

  getTeacherRecords() {
    const raw = localStorage.getItem(TEACHER_RECORDS_STORAGE_KEY);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },

  saveTeacherRecords(records) {
    localStorage.setItem(TEACHER_RECORDS_STORAGE_KEY, JSON.stringify(records));
  },

  clearTeacherRecords() {
    localStorage.removeItem(TEACHER_RECORDS_STORAGE_KEY);
    localStorage.removeItem(TEACHER_LAST_IMPORT_STORAGE_KEY);
  },

  getTeacherLastImportAt() {
    const value = Number(localStorage.getItem(TEACHER_LAST_IMPORT_STORAGE_KEY));
    return value > 0 ? value : null;
  },

  // The PIN only keeps students from wandering into the teacher screen by
  // accident; it is stored in plain text and is not a security boundary.
  getTeacherPin() {
    return localStorage.getItem(TEACHER_PIN_STORAGE_KEY) || DEFAULT_TEACHER_PIN;
  },

  setTeacherPin(pin) {
    localStorage.setItem(TEACHER_PIN_STORAGE_KEY, pin);
  },

  checkTeacherPin(pin) {
    return pin === this.getTeacherPin();
  },

  getTeacherStudentNames() {
    return [...new Set(this.getTeacherRecords().map((record) => record.name))].sort((a, b) =>
      a.localeCompare(b, "ko"),
    );
  },
};
