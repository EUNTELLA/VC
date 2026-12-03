// Created: 2026-10-22 11:35:15

// Centralizes all localStorage-backed persistence for the quiz app. script.js
// never touches localStorage directly — every read/write goes through the
// `dataManager` instance below, so the storage format only changes here.
const HISTORY_STORAGE_KEY = "quizMaster.history";
const PROFILE_STORAGE_KEY = "quizMaster.profile";
// Kept under its original pre-Step-5 name: students' existing rankings live
// here, and the teacher-mode export reads this key.
const RANKINGS_STORAGE_KEY = "week07_quiz_rankings";
const LEGACY_PROFILE_STORAGE_KEY = "week07_quiz_profile";
const MAX_STORED_GAMES = 100;
const LEADERBOARD_SIZE = 10;
const POINTS_PER_XP = 10;
const XP_PER_LEVEL = 100;
const DEFAULT_PLAYER_NAME = "Player";
const MAX_PLAYER_NAME_LENGTH = 10;
const DEFAULT_AVATAR = "😀";
const BACKUP_FORMAT = "quiz-master-backup";
// Students play on their own devices, so the teacher keeps imported
// records under a separate key instead of mixing them into this device's
// own rankings. No MAX_STORED_GAMES cap: a whole class easily exceeds 100.
const TEACHER_RECORDS_STORAGE_KEY = "week07_quiz_teacher_records";
const TEACHER_PIN_STORAGE_KEY = "week07_quiz_teacher_pin";
const TEACHER_LAST_IMPORT_STORAGE_KEY = "week07_quiz_teacher_last_import";
const DEFAULT_TEACHER_PIN = "0000";

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function toNumber(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function percentOf(correct, total) {
  return total > 0 ? Math.round((correct / total) * 100) : 0;
}

class LocalDataManager {
  _getRaw(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  _remove(key) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Storage unavailable (e.g. blocked site data): nothing to remove.
    }
  }

  _trySet(key, value) {
    try {
      localStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
      return null;
    } catch (error) {
      return error;
    }
  }

  _isQuotaError(error) {
    return (
      error instanceof DOMException &&
      (error.name === "QuotaExceededError" || error.name === "NS_ERROR_DOM_QUOTA_REACHED")
    );
  }

  // Corrupted JSON (or a value of the wrong shape) is overwritten with the
  // fallback so the app recovers instead of failing on every load.
  _read(key, fallback, isValid) {
    const raw = this._getRaw(key);
    if (raw === null) return fallback;
    try {
      const parsed = JSON.parse(raw);
      if (isValid(parsed)) return parsed;
    } catch {
      // Falls through to recovery below.
    }
    if (fallback === null) this._remove(key);
    else this._trySet(key, fallback);
    return fallback;
  }

  // On QuotaExceededError, frees space by dropping the oldest game-history
  // entries one at a time and retries. Rankings are never trimmed this way.
  _write(key, value) {
    const history = key === HISTORY_STORAGE_KEY ? value : this._loadHistory();
    for (;;) {
      const error = this._trySet(key, value);
      if (!error) return true;
      if (!this._isQuotaError(error) || history.length === 0) return false;
      history.shift();
      if (key !== HISTORY_STORAGE_KEY) this._trySet(HISTORY_STORAGE_KEY, history);
    }
  }

  _createId() {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }

  // Oldest first, so trimming to MAX_STORED_GAMES is a shift().
  _loadHistory() {
    return this._read(HISTORY_STORAGE_KEY, [], Array.isArray).filter(isPlainObject);
  }

  _loadRankings() {
    return this._read(RANKINGS_STORAGE_KEY, [], Array.isArray).filter(isPlainObject);
  }

  // mode가 없는 기록은 4-3단계(게임모드 도입) 이전에 저장된 것. 스피드
  // 퀴즈는 그때 존재하지 않았으므로 문항 수(40이면 전체 도전, 아니면
  // 카테고리별)로만 추정해도 충분하다.
  inferMode(record) {
    if (record.mode) return record.mode;
    return record.total === 40 ? "full" : "category";
  }

  // Converts a pre-Step-5 ranking into the history shape. Fields rankings
  // never stored stay null so the UI can show "-" for them.
  _rankingToHistory(record) {
    const correct = toNumber(record.score);
    const total = toNumber(record.total);
    return {
      id: record.id || this._createId(),
      name: typeof record.name === "string" ? record.name : DEFAULT_PLAYER_NAME,
      mode: this.inferMode(record),
      category: record.category || null,
      points: toNumber(record.points),
      correct,
      total,
      accuracy: percentOf(correct, total),
      elapsedMs: null,
      maxCombo: null,
      hintCount: null,
      difficultyBreakdown: {},
      categoryBreakdown: isPlainObject(record.categoryBreakdown) ? record.categoryBreakdown : {},
      playedAt: typeof record.playedAt === "number" ? record.playedAt : null,
      legacy: true,
    };
  }

  _legacyHistory() {
    return this._loadRankings()
      .map((record) => this._rankingToHistory(record))
      .sort((a, b) => toNumber(a.playedAt) - toNumber(b.playedAt));
  }

  // ---- Profile ----

  _normalizeProfile(profile) {
    const name =
      typeof profile.name === "string" && profile.name.trim()
        ? profile.name.trim().slice(0, MAX_PLAYER_NAME_LENGTH)
        : DEFAULT_PLAYER_NAME;
    // XP is derived from lifetime points rather than from the 100-game
    // history, so trimming old games never lowers a player's level.
    const lifetimePoints = Math.max(0, toNumber(profile.lifetimePoints));
    return {
      name,
      avatar: typeof profile.avatar === "string" && profile.avatar ? profile.avatar : DEFAULT_AVATAR,
      lifetimePoints,
      xp: Math.floor(lifetimePoints / POINTS_PER_XP),
      joinedAt: toNumber(profile.joinedAt) || Date.now(),
    };
  }

  // First run after Step 5: carries over the old nickname and the points
  // already earned in existing rankings.
  _createInitialProfile() {
    const legacy = this._read(LEGACY_PROFILE_STORAGE_KEY, null, isPlainObject);
    const rankings = this._loadRankings();
    const playedAts = rankings.map((record) => record.playedAt).filter((value) => toNumber(value) > 0);
    return this._normalizeProfile({
      name: legacy ? legacy.name : "",
      lifetimePoints: rankings.reduce((sum, record) => sum + toNumber(record.points), 0),
      joinedAt: playedAts.length > 0 ? Math.min(...playedAts) : Date.now(),
    });
  }

  getProfile() {
    const stored = this._read(PROFILE_STORAGE_KEY, null, isPlainObject);
    if (stored) return this._normalizeProfile(stored);
    const profile = this._createInitialProfile();
    this._write(PROFILE_STORAGE_KEY, profile);
    return profile;
  }

  saveProfile(changes) {
    const profile = this._normalizeProfile({ ...this.getProfile(), ...changes });
    this._write(PROFILE_STORAGE_KEY, profile);
    return profile;
  }

  getLevelInfo(xp) {
    const xpIntoLevel = xp % XP_PER_LEVEL;
    return {
      level: Math.floor(xp / XP_PER_LEVEL) + 1,
      xpIntoLevel,
      xpPerLevel: XP_PER_LEVEL,
      xpToNextLevel: XP_PER_LEVEL - xpIntoLevel,
    };
  }

  // ---- Game results ----

  // The rankings key keeps its pre-Step-5 shape (`score` = correct count),
  // which the teacher-mode export also reads.
  toRankingRecord(record) {
    return {
      id: record.id,
      name: record.name,
      score: record.correct,
      total: record.total,
      points: record.points,
      mode: record.mode,
      category: record.category,
      categoryBreakdown: record.categoryBreakdown,
      playedAt: record.playedAt,
    };
  }

  // 게임 한 판이 끝날 때 호출해 자동 저장한다. 상세 기록은 history에,
  // 순위표용 요약은 기존 rankings 키에 함께 남긴다.
  saveGameResult(result) {
    const profile = this.getProfile();
    const points = toNumber(result.points);
    const correct = toNumber(result.correct);
    const total = toNumber(result.total);
    const record = {
      id: this._createId(),
      name: profile.name,
      mode: result.mode,
      category: result.mode === "category" ? result.category : null,
      points,
      correct,
      total,
      accuracy: percentOf(correct, total),
      elapsedMs: toNumber(result.elapsedMs),
      maxCombo: toNumber(result.maxCombo),
      hintCount: toNumber(result.hintCount),
      difficultyBreakdown: result.difficultyBreakdown || {},
      categoryBreakdown: result.categoryBreakdown || {},
      playedAt: Date.now(),
    };

    // The first new-format game seeds history with the old rankings so
    // stats continue from them instead of restarting at zero.
    let history = this._loadHistory();
    if (history.length === 0) history = this._legacyHistory();
    history.push(record);
    while (history.length > MAX_STORED_GAMES) history.shift();
    this._write(HISTORY_STORAGE_KEY, history);

    const rankings = this._loadRankings();
    rankings.push(this.toRankingRecord(record));
    rankings.sort((a, b) => toNumber(b.playedAt) - toNumber(a.playedAt));
    this._write(RANKINGS_STORAGE_KEY, rankings.slice(0, MAX_STORED_GAMES));

    this.saveProfile({ lifetimePoints: profile.lifetimePoints + points });
    return record;
  }

  // When there is no new-format history yet, falls back to the old
  // rankings; fields they never stored are reported as null.
  getStatistics() {
    const history = this._loadHistory();
    const isLegacy = history.length === 0;
    const records = isLegacy ? this._legacyHistory() : history;
    const profile = this.getProfile();

    const stats = {
      isLegacy,
      totalGames: records.length,
      totalPoints: 0,
      averagePoints: 0,
      totalQuestions: 0,
      totalCorrect: 0,
      accuracy: 0,
      xp: profile.xp,
      ...this.getLevelInfo(profile.xp),
      categoryStats: {},
      difficultyStats: {},
      recentGames: records.slice(-10),
    };

    for (const record of records) {
      stats.totalPoints += toNumber(record.points);
      stats.totalCorrect += toNumber(record.correct);
      stats.totalQuestions += toNumber(record.total);

      for (const [category, catStats] of Object.entries(record.categoryBreakdown || {})) {
        if (!stats.categoryStats[category]) {
          stats.categoryStats[category] = { games: 0, correct: 0, total: 0, accuracy: 0 };
        }
        const entry = stats.categoryStats[category];
        entry.games += 1;
        entry.correct += toNumber(catStats.correct);
        entry.total += toNumber(catStats.total);
      }

      for (const [difficulty, diffStats] of Object.entries(record.difficultyBreakdown || {})) {
        if (!stats.difficultyStats[difficulty]) {
          stats.difficultyStats[difficulty] = { correct: 0, total: 0, accuracy: 0 };
        }
        const entry = stats.difficultyStats[difficulty];
        entry.correct += toNumber(diffStats.correct);
        entry.total += toNumber(diffStats.total);
      }
    }

    stats.averagePoints = stats.totalGames > 0 ? Math.round(stats.totalPoints / stats.totalGames) : 0;
    stats.accuracy = percentOf(stats.totalCorrect, stats.totalQuestions);
    for (const entry of [...Object.values(stats.categoryStats), ...Object.values(stats.difficultyStats)]) {
      entry.accuracy = percentOf(entry.correct, entry.total);
    }
    return stats;
  }

  // ---- Leaderboard ----

  // Compared as Date timestamps from local midnight, not as date strings.
  _periodStart(period) {
    if (period !== "daily" && period !== "weekly") return null;
    const now = new Date();
    const daysBack = period === "daily" ? 0 : 6;
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysBack).getTime();
  }

  _toLeaderboardEntry(record) {
    const correct = toNumber(record.score);
    const total = toNumber(record.total);
    return {
      name: typeof record.name === "string" ? record.name : DEFAULT_PLAYER_NAME,
      category: record.category || null,
      points: toNumber(record.points),
      correct,
      total,
      accuracy: percentOf(correct, total),
      playedAt: typeof record.playedAt === "number" ? record.playedAt : null,
    };
  }

  // period: "all" | "weekly" (last 7 days incl. today) | "daily" (today).
  // Points aren't comparable across modes (different question counts and
  // time limits), so the board is always scoped to one mode.
  getLeaderboard(period = "all", { mode = "full", category = "all" } = {}) {
    const since = this._periodStart(period);
    return this._loadRankings()
      .filter((record) => this.inferMode(record) === mode)
      .filter((record) => category === "all" || record.category === category)
      .filter((record) => since === null || toNumber(record.playedAt) >= since)
      .sort((a, b) => toNumber(b.points) - toNumber(a.points))
      .slice(0, LEADERBOARD_SIZE)
      .map((record) => this._toLeaderboardEntry(record));
  }

  getPersonalBest(mode) {
    const { name } = this.getProfile();
    const best = this._loadRankings()
      .filter((record) => record.name === name && this.inferMode(record) === mode)
      .sort((a, b) => toNumber(b.points) - toNumber(a.points))[0];
    return best ? this._toLeaderboardEntry(best) : null;
  }

  // ---- Backup / restore / reset ----

  createBackup() {
    return {
      format: BACKUP_FORMAT,
      version: 1,
      exportedAt: Date.now(),
      profile: this.getProfile(),
      history: this._loadHistory(),
      rankings: this._loadRankings(),
    };
  }

  restoreBackup(data) {
    if (
      !isPlainObject(data) ||
      data.format !== BACKUP_FORMAT ||
      !isPlainObject(data.profile) ||
      !Array.isArray(data.history) ||
      !Array.isArray(data.rankings)
    ) {
      return false;
    }
    this._write(PROFILE_STORAGE_KEY, this._normalizeProfile(data.profile));
    this._write(HISTORY_STORAGE_KEY, data.history.filter(isPlainObject).slice(-MAX_STORED_GAMES));
    this._write(RANKINGS_STORAGE_KEY, data.rankings.filter(isPlainObject).slice(0, MAX_STORED_GAMES));
    return true;
  }

  // Teacher-mode data is the teacher's imported class records, not this
  // player's own, so a player reset leaves it alone.
  clearAllData() {
    for (const key of [HISTORY_STORAGE_KEY, PROFILE_STORAGE_KEY, RANKINGS_STORAGE_KEY, LEGACY_PROFILE_STORAGE_KEY]) {
      this._remove(key);
    }
  }

  // ---- Teacher mode ----

  getTeacherRecords() {
    return this._read(TEACHER_RECORDS_STORAGE_KEY, [], Array.isArray);
  }

  saveTeacherRecords(records) {
    this._write(TEACHER_RECORDS_STORAGE_KEY, records);
  }

  clearTeacherRecords() {
    this._remove(TEACHER_RECORDS_STORAGE_KEY);
    this._remove(TEACHER_LAST_IMPORT_STORAGE_KEY);
  }

  getTeacherLastImportAt() {
    const value = Number(this._getRaw(TEACHER_LAST_IMPORT_STORAGE_KEY));
    return value > 0 ? value : null;
  }

  // The PIN only keeps students from wandering into the teacher screen by
  // accident; it is stored in plain text and is not a security boundary.
  getTeacherPin() {
    return this._getRaw(TEACHER_PIN_STORAGE_KEY) || DEFAULT_TEACHER_PIN;
  }

  setTeacherPin(pin) {
    this._trySet(TEACHER_PIN_STORAGE_KEY, String(pin));
  }

  checkTeacherPin(pin) {
    return pin === this.getTeacherPin();
  }

  getTeacherStudentNames() {
    return [...new Set(this.getTeacherRecords().map((record) => record.name))].sort((a, b) =>
      a.localeCompare(b, "ko"),
    );
  }
}

const dataManager = new LocalDataManager();
