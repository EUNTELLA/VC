// Created: 2026-12-02 20:19:19
(function (root) {
  const STATE_KEY = 'pbl_timetracker_sync_state';
  const RECOVERY_KEY = 'pbl_timetracker_sync_recovery';

  class DailySync {
    constructor({ storage, isRecordKey, fetchImpl, onStatus = () => {}, onRemote = () => {}, schedule = (callback, delay) => setTimeout(callback, delay) }) {
      this.storage = storage;
      this.isRecordKey = isRecordKey;
      this.fetch = fetchImpl;
      this.onStatus = onStatus;
      this.onRemote = onRemote;
      this.schedule = schedule;
      this.state = { owner: null, versions: {}, pending: [] };
      try { const saved = JSON.parse(storage.getItem(STATE_KEY)); if (saved && saved.versions && Array.isArray(saved.pending)) this.state = saved; } catch (error) {}
      this.pending = new Set(this.state.pending.filter(isRecordKey));
      this.conflicts = new Map();
      this.running = false;
      this.timer = null;
    }

    persist() {
      this.state.pending = [...this.pending];
      this.storage.setItem(STATE_KEY, JSON.stringify(this.state));
    }

    emit(status) {
      this.onStatus({ pendingCount: this.pending.size, user: this.user, ...status });
    }

    track(key) {
      if (!this.isRecordKey(key)) return;
      this.pending.add(key);
      try {
        this.persist();
        this.emit({ state: 'queued', message: `이 기기에 저장됨 · ${this.pending.size}개 변경 동기화 대기` });
      } catch (error) { this.emit({ state: 'error', message: '동기화 상태를 저장하지 못했습니다. 기록을 백업하세요.' }); }
      if (!this.timer) this.timer = this.schedule(() => { this.timer = null; this.sync(); }, 1000);
    }

    async request(path, options = {}) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20000);
      try {
        const response = await this.fetch(path, { credentials: 'same-origin', cache: 'no-store', ...options, signal: controller.signal });
        if (response.redirected || response.status === 401 || (response.ok && !response.headers.get('content-type')?.includes('application/json'))) {
          throw Object.assign(new Error('같은 계정으로 로그인한 뒤 다시 시도하세요.'), { signInRequired: true });
        }
        if (!response.ok) throw new Error(`동기화 연결 오류 (${response.status}). 이 기기의 변경은 보관됩니다.`);
        return await response.json();
      } catch (error) {
        if (error.name === 'AbortError' || error instanceof TypeError) throw new Error('동기화 연결을 확인하세요. 이 기기의 변경은 보관됩니다.');
        throw error;
      } finally { clearTimeout(timeout); }
    }

    recordKeys() {
      const keys = [];
      for (let index = 0; index < this.storage.length; index++) {
        const key = this.storage.key(index);
        if (this.isRecordKey(key)) keys.push(key);
      }
      return keys;
    }

    pull(rows) {
      let changed = false;
      const seen = new Set();
      for (const row of rows) {
        if (!this.isRecordKey(row.key)) continue;
        seen.add(row.key);
        const remote = row.value === null ? null : JSON.stringify(row.value);
        const current = this.storage.getItem(row.key);
        const base = this.state.versions[row.key];
        if ((!base && current !== null) || (base && current !== base.serialized)) this.pending.add(row.key);
        if (current === remote) {
          this.state.versions[row.key] = { revision: row.revision, serialized: remote };
          this.pending.delete(row.key);
          this.conflicts.delete(row.key);
        } else if (this.pending.has(row.key)) {
          if (!base || base.revision !== row.revision) this.conflicts.set(row.key, row);
        } else {
          if (remote === null) this.storage.removeItem(row.key);
          else this.storage.setItem(row.key, remote);
          this.state.versions[row.key] = { revision: row.revision, serialized: remote };
          this.conflicts.delete(row.key);
          changed = true;
        }
      }
      for (const key of this.recordKeys()) {
        if (!seen.has(key)) this.pending.add(key);
      }
      this.persist();
      if (changed) this.onRemote();
    }

    async sync() {
      if (this.running) { this.again = true; return; }
      this.running = true;
      this.emit({ state: 'syncing', message: '기록을 동기화하고 있어요.' });
      try {
        const [user, remote] = await Promise.all([this.request('/api/me'), this.request('/api/sync')]);
        this.user = user;
        if (this.state.owner && this.state.owner !== user.userId) throw new Error('이 기기에 다른 계정의 기록이 있습니다. 먼저 파일로 백업한 뒤 별도 브라우저 프로필로 접속하세요.');
        this.state.owner = user.userId;
        this.persist();
        this.pull(remote.records);
        const keys = [...this.pending].filter(key => !this.conflicts.has(key));
        for (let index = 0; index < keys.length; index += 50) {
          const changes = keys.slice(index, index + 50).map(key => ({ key,
            value: JSON.parse(this.storage.getItem(key) || 'null'),
            baseRevision: this.state.versions[key]?.revision || 0 }));
          const sent = new Map(changes.map(change => [change.key, change.value === null ? null : JSON.stringify(change.value)]));
          const result = await this.request('/api/sync', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ changes }) });
          for (const applied of result.applied) {
            this.state.versions[applied.key] = { revision: applied.revision, serialized: sent.get(applied.key) };
            if (this.storage.getItem(applied.key) === sent.get(applied.key)) this.pending.delete(applied.key);
          }
          for (const conflict of result.conflicts) this.conflicts.set(conflict.key, conflict);
          this.persist();
        }
        this.emit(this.conflicts.size
          ? { state: 'conflict', message: `${this.conflicts.size}개 기록이 다른 기기와 겹쳐요. 유지할 내용을 선택하세요.`, conflicts: this.conflicts.size, user }
          : { state: 'ready', message: this.pending.size ? '새 변경을 이어서 동기화합니다.' : '동기화 완료 · 다른 기기에서도 같은 계정으로 접속하세요.', user });
        if (this.pending.size > this.conflicts.size) this.again = true;
      } catch (error) {
        if (error.signInRequired) this.user = null;
        this.emit({ state: 'error', message: error.message || '연결을 확인하세요. 이 기기의 변경은 보관됩니다.', user: this.user });
      } finally {
        this.running = false;
        if (this.again) { this.again = false; this.schedule(() => this.sync(), 1000); }
      }
    }

    async resolve(useCloud) {
      const recovery = {};
      for (const [key, row] of this.conflicts) {
        const losing = useCloud ? JSON.parse(this.storage.getItem(key) || 'null') : row.value;
        if (losing !== null) recovery[key] = losing;
      }
      if (Object.keys(recovery).length) this.storage.setItem(RECOVERY_KEY, JSON.stringify({ version: 1, data: recovery }));
      for (const [key, row] of this.conflicts) {
        const serialized = row.value === null ? null : JSON.stringify(row.value);
        this.state.versions[key] = { revision: row.revision, serialized };
        if (useCloud) {
          if (serialized === null) this.storage.removeItem(key); else this.storage.setItem(key, serialized);
          this.pending.delete(key);
        } else this.pending.add(key);
      }
      this.conflicts.clear();
      this.persist();
      this.onRemote();
      await this.sync();
    }
  }

  root.DailySync = DailySync;
  if (typeof module !== 'undefined') module.exports = DailySync;
})(typeof window !== 'undefined' ? window : globalThis);
