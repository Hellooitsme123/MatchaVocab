// Steep: game options (Settings > Game options). Kept apart from progress, so Reset progress leaves them alone.
(function (root) {
  'use strict';
  const KEY = 'steep.prefs';
  const DEFAULTS = {
    roundLength: 15,
    matchDirection: 'mixed',   // mixed | word (word -> meaning) | def (meaning -> word)
    blastSpeed: 'normal',      // gentle | normal | fast
    blastLives: 3,
    blastSpeedUp: true,
    blastPrompts: 'mixed',     // mixed | definition | sentence
    curveballs: true,          // Definition Match sometimes shows a word's second meaning
  };
  const ALLOWED = {
    roundLength: [10, 15, 20, 30],
    matchDirection: ['mixed', 'word', 'def'],
    blastSpeed: ['gentle', 'normal', 'fast'],
    blastLives: [1, 3, 5],
    blastSpeedUp: [true, false],
    blastPrompts: ['mixed', 'definition', 'sentence'],
    curveballs: [true, false],
  };
  // How long a drop takes to fall, relative to normal (bigger = slower).
  const SPEED_FACTOR = { gentle: 1.4, normal: 1, fast: 0.7 };

  let prefs = { ...DEFAULTS };

  function load() {
    prefs = { ...DEFAULTS };
    try {
      const saved = JSON.parse(root.localStorage.getItem(KEY) || '{}');
      for (const k of Object.keys(DEFAULTS)) if (ALLOWED[k].includes(saved[k])) prefs[k] = saved[k];
    } catch (e) { /* defaults */ }
    return prefs;
  }

  function set(key, value) {
    if (!(key in ALLOWED) || !ALLOWED[key].includes(value)) return false;
    prefs[key] = value;
    try { root.localStorage.setItem(KEY, JSON.stringify(prefs)); } catch (e) { /* in memory */ }
    return true;
  }

  // Best Blast scores are kept per speed + lives, so an easier setup never beats a harder one's record.
  const blastKey = (p = prefs) => `${p.blastSpeed}-${p.blastLives}`;
  const isDefaultBlast = (p = prefs) => blastKey(p) === blastKey(DEFAULTS);

  root.Steep = root.Steep || {};
  root.Steep.prefs = {
    load, set, blastKey, isDefaultBlast, DEFAULTS, ALLOWED, SPEED_FACTOR,
    get: (k) => prefs[k],
    all: () => ({ ...prefs }),
  };
})(typeof window !== 'undefined' ? window : globalThis);
