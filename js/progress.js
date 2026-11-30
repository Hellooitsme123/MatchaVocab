// Steep: progress storage + word picking (spec §6).
// Exposes window.Steep.progress. No DOM access here, so it can be tested in Node.
(function (root) {
  'use strict';
  const KEY = 'steep.v1';
  const DAY_MS = 86400000;

  const dayKey = (t = Date.now()) => {
    const d = new Date(t);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  // bestBlast = best at the default Blast setup (normal speed, 3 lives); bestBlastBy = the other setups.
  const blankState = () => ({ version: 1, words: {}, days: {}, bestBlast: 0, bestBlastBy: {} });
  let state = blankState();
  let storageOk = true;

  function load() {
    try {
      const raw = root.localStorage && root.localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.version === 1) state = { ...blankState(), ...parsed };
      }
    } catch (e) {
      storageOk = false; // keep working in memory
    }
    return state;
  }

  function save() {
    try {
      if (root.localStorage) root.localStorage.setItem(KEY, JSON.stringify(state));
      storageOk = true;
    } catch (e) {
      storageOk = false;
    }
  }

  function stats(word) {
    if (!state.words[word]) {
      state.words[word] = {
        seen: 0, correct: 0, misses: 0, streak: 0, lastSeen: 0,
        history: [], familiar: false, tooEasy: false, sentence: 0,
      };
    }
    return state.words[word];
  }
  const peek = (word) => state.words[word];

  // Familiar = last 5 attempts all correct, spread over 2+ different days.
  function computeFamiliar(s) {
    const h = s.history;
    return h.length >= 5 && h.every((x) => x.ok) && new Set(h.map((x) => x.day)).size >= 2;
  }

  // Record one answer. Returns the updated stats.
  function record(word, ok, now = Date.now()) {
    const s = stats(word);
    s.seen += 1;
    s.lastSeen = now;
    s.history = [...s.history, { ok, day: dayKey(now) }].slice(-5);
    if (ok) {
      s.correct += 1;
      s.streak += 1;
    } else {
      s.misses += 1;
      s.streak = 0;
      s.tooEasy = false; // a miss always resets ease
    }
    s.familiar = computeFamiliar(s);
    const d = (state.days[dayKey(now)] = state.days[dayKey(now)] || { right: 0, total: 0 });
    d.total += 1;
    if (ok) d.right += 1;
    save();
    return s;
  }

  function setTooEasy(word, on) {
    stats(word).tooEasy = !!on;
    save();
  }

  // Trouble = 2+ misses, until answered right 3 times in a row.
  const isTrouble = (word) => {
    const s = peek(word);
    return !!s && s.misses >= 2 && s.streak < 3;
  };

  // One label per word for the Word Bank: new, trouble, familiar or learning.
  function status(word) {
    const s = peek(word);
    if (!s || !s.seen) return 'new';
    if (isTrouble(word)) return 'trouble';
    if (s.familiar) return 'familiar';
    return 'learning';
  }

  function weight(entry, now = Date.now()) {
    const s = peek(entry.word);
    let base;
    if (!s || s.seen === 0) base = 3;
    else if (s.familiar) base = 0.5;
    else if (s.misses > 0 && s.streak < 3) base = Math.min(3 + s.misses * 2, 10);
    else base = 1;

    const imp = entry.importance || 1;
    const importanceBoost = imp >= 3 ? 1.5 : imp === 2 ? 1.25 : 1;

    let ease = 1;
    if (s && s.tooEasy) ease = 0.2;
    else if (s && s.misses === 0 && s.correct >= 3) ease = 0.5;

    const staleness = s && s.lastSeen ? 1 + Math.min((now - s.lastSeen) / DAY_MS / 7, 1) : 1;
    return base * importanceBoost * ease * staleness;
  }

  // Weighted random pick. `recent` = words already used this run: none repeats until the pool is used up,
  // then avoid the last 5, and never the last word.
  function pick(pool, recent = [], rand = Math.random) {
    if (!pool.length) return null;
    const last = recent[recent.length - 1];
    let candidates = pool.filter((e) => !recent.includes(e.word));
    if (!candidates.length) candidates = pool.filter((e) => !recent.slice(-5).includes(e.word));
    if (!candidates.length) candidates = pool.filter((e) => e.word !== last);
    if (!candidates.length) candidates = pool;
    const ws = candidates.map((e) => weight(e));
    let r = rand() * ws.reduce((a, b) => a + b, 0);
    for (let i = 0; i < candidates.length; i++) {
      r -= ws[i];
      if (r <= 0) return candidates[i];
    }
    return candidates[candidates.length - 1];
  }

  // Cycle through a word's 3 sentences across sessions.
  function nextSentenceIndex(word, count = 3) {
    const s = stats(word);
    const i = s.sentence % count;
    s.sentence = (s.sentence + 1) % count;
    save();
    return i;
  }

  function reset() {
    state = blankState();
    save();
  }

  function today() {
    return state.days[dayKey()] || { right: 0, total: 0 };
  }

  // Consecutive days (ending today or yesterday) with at least one answer.
  function dayStreak(now = Date.now()) {
    let n = 0;
    let t = now;
    if (!state.days[dayKey(t)]) t -= DAY_MS;
    while (state.days[dayKey(t)]) {
      n += 1;
      t -= DAY_MS;
    }
    return n;
  }

  const DEFAULT_BLAST = 'normal-3';
  function bestBlastFor(key = DEFAULT_BLAST) {
    return key === DEFAULT_BLAST ? state.bestBlast || 0 : (state.bestBlastBy || {})[key] || 0;
  }
  function setBestBlast(score, key = DEFAULT_BLAST) {
    if (score <= bestBlastFor(key)) return false;
    if (key === DEFAULT_BLAST) state.bestBlast = score;
    else state.bestBlastBy = { ...(state.bestBlastBy || {}), [key]: score };
    save();
    return true;
  }

  root.Steep = root.Steep || {};
  root.Steep.progress = {
    load, save, reset, record, setTooEasy, isTrouble, status, weight, pick, nextSentenceIndex,
    stats: (w) => ({ ...stats(w) }), peek, today, dayStreak, setBestBlast, bestBlastFor, dayKey,
    get bestBlast() { return state.bestBlast; },
    get storageOk() { return storageOk; },
    _state: () => state,
  };
})(typeof window !== 'undefined' ? window : globalThis);
