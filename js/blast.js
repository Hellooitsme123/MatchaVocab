// Steep: Blast, the arcade mode (spec §4c), with the auto "Steep on it" pause (spec §5).
// Main senses only: every prompt has exactly one right drop.
(function (root) {
  'use strict';
  const P = () => root.Steep.progress;
  const U = () => root.Steep.util;
  const Q = () => root.Steep.quiz;
  const $ = (sel) => document.querySelector(sel);

  const BASE_FALL_MS = 9000;   // time for a drop to fall the whole field at the start
  const MIN_FALL_MS = 4200;    // speed cap
  const SPEEDUP = 0.9;         // every 5 correct answers, 10% faster
  const HIT_MS = 420;          // pause after a hit before the next prompt
  const MISS_MS = 1100;        // pause after a miss, long enough to see the right drop
  const COMBO_MESSAGES = { 5: 'Nicely whisked', 10: 'Whisked to perfection 🍵', 15: 'Ceremonial grade 🍵' };

  const Prefs = () => root.Steep.prefs;
  // speed: gentle | normal | fast scales the whole curve; speedUp false keeps the starting speed all run.
  function fallMs(correct, { speed = 'normal', speedUp = true } = {}) {
    const f = (Prefs() && Prefs().SPEED_FACTOR[speed]) || 1;
    const steps = speedUp ? Math.floor(correct / 5) : 0;
    return Math.max(MIN_FALL_MS * f, BASE_FALL_MS * f * Math.pow(SPEEDUP, steps));
  }
  // 10 points a hit; ×2 from a combo of 5, ×3 from 10.
  const points = (combo) => 10 * Math.min(3, 1 + Math.floor(combo / 5));

  // One prompt: a definition or a blanked main-sense sentence, plus 4 words. Pure.
  // kinds: 'mixed', 'definition' or 'sentence' (from Game options).
  function buildPrompt(entry, pool, all, rand = Math.random, kinds = 'mixed') {
    const kind = kinds === 'mixed' ? (rand() < 0.5 ? 'sentence' : 'definition') : kinds;
    const sentence = kind === 'sentence' ? entry.sentences[Math.floor(rand() * entry.sentences.length)] : null;
    const words = Q().shuffle([entry, ...Q().pickDistractors(entry, entry.pos, pool, all, rand)], rand).map((e) => e.word);
    return { entry, kind, sentence, words, answer: entry.word };
  }

  let g = null; // the current run

  function start({ pool, title = null }) {
    stop();
    g = {
      pool, title, all: root.WORDS, recent: [],
      opts: Prefs().all(), key: Prefs().blastKey(),
      score: 0, combo: 0, bestCombo: 0, correct: 0, attempts: 0, missed: [],
      q: null, drops: [], state: 'running', prev: null, wait: 0, after: null,
      last: 0, raf: 0, areaH: 0,
    };
    g.lives = g.maxLives = g.opts.blastLives;
    g.fall = fallMs(0, { speed: g.opts.blastSpeed, speedUp: g.opts.blastSpeedUp });
    root.Steep.main.show('blast');
    $('#blast-paused').hidden = true;
    $('#blast-steep').hidden = true;
    renderLives();
    renderHud();
    measure();
    nextPrompt();
    g.last = performance.now();
    g.raf = requestAnimationFrame(tick);
  }

  function stop() {
    if (g) cancelAnimationFrame(g.raf);
    g = null;
  }

  function measure() {
    if (!g) return;
    const stage = $('#blast-stage');
    const d = g.drops[0] && g.drops[0].el;
    g.areaH = Math.max(0, stage.clientHeight - (d ? d.offsetHeight : 110) - 8);
  }

  function nextPrompt() {
    const entry = P().pick(g.pool, g.recent);
    g.recent.push(entry.word);
    g.q = buildPrompt(entry, g.pool, g.all, Math.random, g.opts.blastPrompts);
    g.fall = fallMs(g.correct, { speed: g.opts.blastSpeed, speedUp: g.opts.blastSpeedUp });

    const prompt = $('#blast-prompt');
    if (g.q.kind === 'sentence') {
      $('#blast-kind').textContent = 'Which word fills the blank?';
      prompt.innerHTML = U().blankSentence(g.q.sentence);
    } else {
      $('#blast-kind').textContent = `Which word means this? (${entry.pos})`;
      prompt.textContent = entry.definition;
    }
    const spoken = g.q.kind === 'sentence' ? g.q.sentence.replace(/\*[^*]+\*/, 'blank') : entry.definition;
    say(`${$('#blast-kind').textContent} ${spoken}. Choices: ${g.q.words.map((w, i) => `${i + 1}, ${w}`).join('; ')}.`);

    const area = $('#blast-drops');
    area.innerHTML = '';
    g.drops = g.q.words.map((w, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `drop lane-${i}`;
      b.style.setProperty('--lane', i);
      b.innerHTML = `<span class="drop-ball"><svg aria-hidden="true" focusable="false"><use href="#i-drop"/></svg><span class="drop-key" aria-hidden="true">${i + 1}</span></span><span class="drop-word">${U().esc(w)}</span>`;
      b.setAttribute('aria-label', `${i + 1}: ${w}`);
      b.addEventListener('click', () => hit(i));
      area.appendChild(b);
      // staggered starts above the field; neighbours alternate high/low so long labels never sit side by side
      return { el: b, word: w, y: -0.06 - (i % 2) * 0.2 - Math.random() * 0.05, landed: false };
    });
    measure();
    g.state = 'running';
    place();
  }

  function place() {
    for (const d of g.drops) d.el.style.transform = `translateY(${Math.round(Math.min(d.y, 1) * g.areaH)}px)`;
  }

  function tick(now) {
    if (!g) return;
    const dt = Math.min(now - g.last, 100); // a long frame (tab switch, debugger) never skips ahead
    g.last = now;
    if (g.state === 'running') {
      for (const d of g.drops) {
        d.y += dt / g.fall;
        if (d.y >= 1 && !d.landed && d.word !== g.q.answer) {
          d.landed = true;
          d.el.classList.add('landed');
        }
      }
      place();
      const answer = g.drops.find((d) => d.word === g.q.answer);
      if (answer.y >= 1) miss(null);
    } else if (g.state === 'resolving') {
      g.wait -= dt;
      if (g.wait <= 0) {
        const fn = g.after;
        g.after = null;
        g.state = 'between';
        fn();
      }
    }
    if (g) g.raf = requestAnimationFrame(tick);
  }

  function resolve(ms, fn) {
    g.state = 'resolving';
    g.wait = ms;
    g.after = fn;
  }

  function fillBlank(ok) {
    const blank = $('#blast-prompt .blank');
    if (blank) blank.classList.add('is-filled', ok ? 'ok' : 'no');
  }

  function hit(i) {
    if (!g || g.state !== 'running') return;
    const d = g.drops[i];
    if (!d) return;
    if (d.word !== g.q.answer) {
      d.el.classList.add('is-wrong');
      miss(d);
      return;
    }
    g.correct += 1;
    g.attempts += 1;
    g.combo += 1;
    g.bestCombo = Math.max(g.bestCombo, g.combo);
    const pts = points(g.combo);
    g.score += pts;
    P().record(g.q.answer, true);
    d.el.classList.add('burst');
    g.drops.forEach((x) => { if (x !== d) x.el.classList.add('fade'); });
    fillBlank(true);
    if (COMBO_MESSAGES[g.combo]) toast(COMBO_MESSAGES[g.combo]);
    say(`Correct, plus ${pts}.`);
    renderHud();
    resolve(HIT_MS, nextPrompt);
  }

  function miss(wrongDrop) {
    const word = g.q.answer;
    g.attempts += 1;
    g.combo = 0;
    g.lives -= 1;
    const s = P().record(word, false);
    if (!g.missed.includes(word)) g.missed.push(word);
    g.drops.forEach((x) => {
      if (x.word === word) x.el.classList.add('is-answer');
      else if (x !== wrongDrop) x.el.classList.add('fade');
    });
    fillBlank(false);
    say(wrongDrop ? `Not ${wrongDrop.word}. The answer was ${word}.` : `Too slow. The answer was ${word}.`);
    renderLives();
    renderHud();
    resolve(MISS_MS, () => {
      if (g.lives <= 0) return gameOver();
      if (s.misses >= 2) return steepPanel(word, s.misses);
      nextPrompt();
    });
  }

  // Spec §5: missing a word that's at 2+ misses pauses the run and offers the study card.
  function steepPanel(word, misses) {
    g.state = 'steep';
    $('#blast-steep-text').innerHTML = `You've missed <em>${U().esc(word)}</em> ${misses}×. Steep on it?`;
    $('#blast-steep').hidden = false;
    $('#blast-drops').classList.add('dimmed');
    $('#blast-learn').onclick = () => root.Steep.learn.open(word, { onClose: continueAfterSteep });
    $('#blast-keep').onclick = continueAfterSteep;
    $('#blast-learn').focus();
  }

  function continueAfterSteep() {
    if (!g || g.state !== 'steep') return;
    $('#blast-steep').hidden = true;
    $('#blast-drops').classList.remove('dimmed');
    g.last = performance.now();
    nextPrompt();
    $('#blast-stage').focus({ preventScroll: true });
  }

  function pause() {
    if (!g || !['running', 'resolving'].includes(g.state)) return false;
    g.prev = g.state;
    g.state = 'paused';
    $('#blast-paused').hidden = false;
    $('#blast-drops').classList.add('dimmed');
    $('#blast-pause').setAttribute('aria-pressed', 'true');
    $('#blast-resume').focus();
    return true;
  }

  function resume() {
    if (!g || g.state !== 'paused') return false;
    g.state = g.prev;
    g.last = performance.now();
    $('#blast-paused').hidden = true;
    $('#blast-drops').classList.remove('dimmed');
    $('#blast-pause').setAttribute('aria-pressed', 'false');
    $('#blast-stage').focus({ preventScroll: true });
    return true;
  }

  function gameOver() {
    const r = g;
    stop();
    const best = P().bestBlastFor(r.key);
    const isBest = P().setBestBlast(r.score, r.key);
    root.Steep.main.showResults({
      title: r.title || 'Blast',
      score: r.correct,
      total: r.attempts,
      scoreText: `${r.score} points`,
      note: `Best combo: ${r.bestCombo} in a row. ` +
        (isBest ? (best ? `New best score, up from ${best}.` : 'Your first best score.') : `Your best is ${best}.`) +
        (Prefs().isDefaultBlast(r.opts) ? '' : ` (Best scores are kept separately for ${blastSetupLabel(r.opts)}.)`),
      missed: r.missed,
      again: () => start({ pool: r.pool, title: r.title }),
    });
  }

  const blastSetupLabel = (o) => `${o.blastSpeed} speed with ${o.blastLives} ${o.blastLives === 1 ? 'life' : 'lives'}`;

  // ---------- HUD ----------
  function renderLives() {
    const list = $('#blast-lives');
    list.setAttribute('aria-label', `${g.lives} ${g.lives === 1 ? 'life' : 'lives'} left`);
    list.innerHTML = Array.from({ length: g.maxLives }, (_, i) =>
      `<li><svg class="life${i < g.lives ? '' : ' is-empty'}" aria-hidden="true" focusable="false"><use href="#i-cup"/></svg></li>`).join('');
  }

  function renderHud() {
    $('#blast-score').textContent = String(g.score);
    $('#blast-combo').textContent = String(g.combo);
    // the latte glass fills toward a combo of 15
    const level = Math.min(g.combo, 15) / 15;
    const top = 8, bottom = 114, h = (bottom - top) * level;
    const foam = Math.min(h, 7);
    const m = $('#glass-matcha'), f = $('#glass-foam');
    m.setAttribute('y', String(bottom - h + foam));
    m.setAttribute('height', String(Math.max(0, h - foam)));
    f.setAttribute('y', String(bottom - h));
    f.setAttribute('height', String(foam));
  }

  function toast(text) {
    const t = $('#blast-toast');
    t.textContent = text;
    t.classList.remove('show');
    void t.offsetWidth;
    t.classList.add('show');
    say(text);
  }

  function say(text) {
    $('#blast-status').textContent = text;
  }

  // ---------- input ----------
  function onKey(e) {
    if (!g) return false;
    if (e.key === ' ' || e.key === 'Spacebar') {
      if (g.state === 'paused') return resume();
      if (g.state === 'steep') return false; // let Space press the focused button
      return pause();
    }
    if (/^[1-4]$/.test(e.key) && g.state === 'running') {
      hit(Number(e.key) - 1);
      return true;
    }
    return false;
  }

  function onHidden() {
    if (document.hidden) pause();
  }

  function init() {
    $('#blast-pause').addEventListener('click', () => (g && g.state === 'paused' ? resume() : pause()));
    $('#blast-resume').addEventListener('click', resume);
    $('#blast-end').addEventListener('click', () => { if (g) gameOver(); });
    document.addEventListener('visibilitychange', onHidden);
    root.addEventListener('resize', () => { if (g) { measure(); place(); } });
  }

  root.Steep = root.Steep || {};
  root.Steep.blast = {
    start, stop, onKey, init, pause, resume, buildPrompt, fallMs, points, blastSetupLabel,
    get active() { return !!g; },
    _game: () => g,
  };
})(typeof window !== 'undefined' ? window : globalThis);
