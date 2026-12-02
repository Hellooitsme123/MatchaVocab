// Steep: shared helpers, screen switching, Home, Results, keyboard routing.
(function (root) {
  'use strict';
  const P = () => root.Steep.progress;
  const $ = (sel) => document.querySelector(sel);

  // ---------- text helpers ----------
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MARK = /\*([^*]+)\*/;
  const markedForm = (sentence) => (sentence.match(MARK) || [, ''])[1];

  const BRUSH = '<svg class="brush" viewBox="0 0 200 24" preserveAspectRatio="none" aria-hidden="true" focusable="false">' +
    '<path d="M4 9C30 3 62 4 96 6s70 0 100-3c2 0 3 2 2 4l-3 8c-1 3-3 4-6 4-30 0-62 4-94 3S28 20 6 21c-3 0-5-2-5-4l1-6c0-1 1-2 2-2z"/></svg>';

  // Sentence with the word replaced by a brushed blank; the word is revealed after answering.
  function blankSentence(sentence) {
    const [before, form, after] = sentence.split(/\*([^*]+)\*/);
    return `${esc(before)}<span class="blank" role="img" aria-label="blank">${BRUSH}<span class="blank-word">${esc(form)}</span></span>${esc(after || '')}`;
  }
  function highlightSentence(sentence) {
    const [before, form, after] = sentence.split(/\*([^*]+)\*/);
    return `${esc(before)}<mark class="hl">${esc(form)}</mark>${esc(after || '')}`;
  }
  // A word sitting on the matcha brush stroke (Definition Match prompt).
  const brushed = (word) => `<span class="brushed">${BRUSH}<span class="brushed-word">${esc(word)}</span></span>`;
  const icon = (name) => `<svg class="icon icon-${name}" aria-hidden="true" focusable="false"><use href="#i-${name}"/></svg>`;

  root.Steep = root.Steep || {};
  root.Steep.util = { esc, markedForm, blankSentence, highlightSentence, brushed, icon };

  // ---------- screens ----------
  const SCREENS = ['home', 'quiz', 'blast', 'trouble', 'bank', 'cats', 'cat', 'results'];
  let current = 'home';
  function show(name) {
    current = name;
    for (const s of SCREENS) {
      const el = $(`#screen-${s}`);
      el.hidden = s !== name;
    }
    document.body.dataset.screen = name;
    root.scrollTo(0, 0);
    const heading = $(`#screen-${name} [data-autofocus]`);
    if (heading) heading.focus({ preventScroll: true });
  }

  // ---------- tiers ----------
  const TIERS = [
    { id: 1, name: 'Light Whisk', blurb: 'hard' },
    { id: 2, name: 'Ceremonial', blurb: 'harder' },
    { id: 3, name: 'Bitter Grade', blurb: 'brutal' },
  ];
  const PREF_KEY = 'steep.tiers';
  let tiers = [1];
  function loadTiers() {
    try {
      const t = JSON.parse(root.localStorage.getItem(PREF_KEY));
      if (Array.isArray(t) && t.length && t.every((x) => [1, 2, 3].includes(x))) tiers = t;
    } catch (e) { /* defaults */ }
  }
  function saveTiers() {
    try { root.localStorage.setItem(PREF_KEY, JSON.stringify(tiers)); } catch (e) { /* in memory */ }
  }
  const poolForTiers = () => root.WORDS.filter((w) => tiers.includes(w.tier));

  function renderTiers() {
    const box = $('#tier-picker');
    box.innerHTML = '';
    for (const t of TIERS) {
      const n = root.WORDS.filter((w) => w.tier === t.id).length;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tier-pill';
      b.setAttribute('aria-pressed', String(tiers.includes(t.id)));
      b.innerHTML = `<span class="tier-name">${t.name}</span><span class="tier-blurb">${t.blurb}, ${n} words</span>`;
      b.addEventListener('click', () => {
        if (tiers.includes(t.id)) {
          if (tiers.length === 1) {
            flash($('#tier-hint'), 'Keep at least one grade selected.');
            return;
          }
          tiers = tiers.filter((x) => x !== t.id);
        } else tiers = [...tiers, t.id].sort();
        saveTiers();
        renderTiers();
        renderHome();
      });
      box.appendChild(b);
    }
  }

  function flash(el, text) {
    el.textContent = text;
    el.classList.remove('flash');
    void el.offsetWidth;
    el.classList.add('flash');
  }

  // ---------- home ----------
  function troubleWords() {
    return root.WORDS.filter((w) => P().isTrouble(w.word))
      .sort((a, b) => P().peek(b.word).misses - P().peek(a.word).misses);
  }

  function renderHome() {
    const t = troubleWords();
    const badge = $('#trouble-badge');
    badge.innerHTML = `${t.length}<span class="sr-only"> to review</span>`;
    badge.hidden = !t.length;
    const all = root.WORDS;
    const familiar = all.filter((w) => (P().peek(w.word) || {}).familiar).length;
    const today = P().today();
    $('#stat-familiar').textContent = `${familiar} / ${all.length}`;
    $('#stat-today').textContent = today.total ? `${Math.round((100 * today.right) / today.total)}%` : '–';
    const prefs = root.Steep.prefs;
    $('#stat-blast').textContent = String(P().bestBlastFor(prefs.blastKey()));
    $('#stat-blast-label').textContent = prefs.isDefaultBlast() ? 'Best Blast'
      : `Best Blast, ${prefs.get('blastSpeed')} with ${prefs.get('blastLives')} ${prefs.get('blastLives') === 1 ? 'life' : 'lives'}`;
    $('#stat-streak').textContent = String(P().dayStreak());
    renderSettings();
    const cats = root.Steep.cats;
    if (cats && cats.list().length) {
      $('#cats-desc').textContent = `See your progress by topic and practice one at a time. ${cats.masteredCount()} of ${cats.list().length} mastered.`;
    }
  }

  // ---------- trouble words (spec §4d) ----------
  function renderTrouble() {
    const words = troubleWords();
    $('#trouble-has').hidden = !words.length;
    $('#trouble-empty').hidden = !!words.length;
    const list = $('#trouble-list');
    list.innerHTML = '';
    for (const w of words) {
      const s = P().peek(w.word);
      const li = document.createElement('li');
      li.className = 'missed-item trouble-item';
      const pips = [0, 1, 2].map((i) => `<span class="pip${i < s.streak ? ' is-on' : ''}"></span>`).join('');
      li.innerHTML = `<div class="trouble-text">
          <p><span class="missed-word">${esc(w.word)}</span> <span class="trouble-pos">${esc(w.pos)}</span></p>
          <p class="missed-def">${esc(w.definition)}</p>
          <p class="trouble-meta">Missed ${s.misses}×. <span class="pips" aria-hidden="true">${pips}</span> ${s.streak} of 3 right in a row to clear it.</p>
        </div>`;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'steep-btn small';
      b.textContent = 'Steep on it';
      b.setAttribute('aria-label', `Steep on it: learn ${w.word}`);
      b.addEventListener('click', () => root.Steep.learn.open(w.word));
      li.appendChild(b);
      list.appendChild(li);
    }
  }

  function showTrouble() {
    root.Steep.quiz.quit();
    root.Steep.blast.stop();
    renderTrouble();
    show('trouble');
  }

  function practiceTrouble() {
    const pool = troubleWords();
    if (!pool.length) return showTrouble();
    root.Steep.quiz.start({ pool, label: 'Trouble Words', mode: 'sentence', poolFn: troubleWords });
  }

  // ---------- game options ----------
  const GAME_OPTIONS = [
    { key: 'roundLength', label: 'Questions per round', hint: 'Sentence Fill, Definition Match and Trouble Words', choices: [[10, '10'], [15, '15'], [20, '20'], [30, '30']] },
    { key: 'matchDirection', label: 'Definition Match shows', choices: [['mixed', 'Both, mixed'], ['word', 'A word, pick the meaning'], ['def', 'A meaning, pick the word']] },
    { key: 'curveballs', label: 'Curveballs', hint: 'Definition Match sometimes shows a second meaning of a word you know', choices: [[true, 'On'], [false, 'Off']] },
    { key: 'blastSpeed', label: 'Blast speed', choices: [['gentle', 'Gentle'], ['normal', 'Normal'], ['fast', 'Fast']] },
    { key: 'blastLives', label: 'Blast lives', choices: [[1, '1'], [3, '3'], [5, '5']] },
    { key: 'blastSpeedUp', label: 'Blast speeds up every 5 right answers', choices: [[true, 'Yes'], [false, 'No']] },
    { key: 'blastPrompts', label: 'Blast prompts', choices: [['mixed', 'Both, mixed'], ['definition', 'Definitions only'], ['sentence', 'Sentences only']] },
  ];

  function renderGameOptions() {
    const box = $('#game-options');
    const prefs = root.Steep.prefs;
    box.innerHTML = '';
    for (const o of GAME_OPTIONS) {
      const fs = document.createElement('fieldset');
      fs.className = 'option';
      fs.innerHTML = `<legend class="option-label">${esc(o.label)}${o.hint ? `<span class="option-hint">${esc(o.hint)}</span>` : ''}</legend>
        <div class="filter-pills">${o.choices.map(([v, text], i) => `
          <label class="filter-pill"><input type="radio" name="opt-${o.key}" value="${i}"${prefs.get(o.key) === v ? ' checked' : ''}><span>${esc(text)}</span></label>`).join('')}</div>`;
      fs.querySelectorAll('input').forEach((input) => input.addEventListener('change', () => {
        prefs.set(o.key, o.choices[Number(input.value)][0]);
        renderHome();
      }));
      box.appendChild(fs);
    }
  }

  // ---------- settings ----------
  function renderSettings() {
    const list = $('#easy-list');
    const easy = root.WORDS.filter((w) => (P().peek(w.word) || {}).tooEasy);
    list.innerHTML = easy.length ? '' : '<li class="easy-empty">None yet. After a correct answer, press Too easy to see that word less often.</li>';
    for (const w of easy) {
      const li = document.createElement('li');
      li.className = 'easy-item';
      li.innerHTML = `<span class="easy-word">${esc(w.word)}</span>`;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ghost-btn small';
      b.textContent = 'Show normally';
      b.setAttribute('aria-label', `Show ${w.word} normally`);
      b.addEventListener('click', () => {
        P().setTooEasy(w.word, false);
        renderSettings();
        $('#easy-title').focus();
      });
      li.appendChild(b);
      list.appendChild(li);
    }
  }

  function initSettings() {
    const startBtn = $('#reset-start');
    const confirm = $('#reset-confirm');
    const done = $('#reset-done');
    const hideConfirm = () => { confirm.hidden = true; startBtn.hidden = false; };
    startBtn.addEventListener('click', () => {
      done.textContent = '';
      startBtn.hidden = true;
      confirm.hidden = false;
      $('#reset-no').focus();
    });
    $('#reset-no').addEventListener('click', () => { hideConfirm(); startBtn.focus(); });
    $('#reset-yes').addEventListener('click', () => {
      P().reset();
      hideConfirm();
      renderHome();
      startBtn.focus();
      done.textContent = 'Progress reset. Every word is fresh again.';
    });
    $('#settings').addEventListener('toggle', () => { if (!$('#settings').open) { hideConfirm(); hideBackupConfirm(); } });
    initBackup();
  }

  // ---------- backup & transfer ----------
  // A backup is every localStorage key starting with "steep." (progress, tiers, prefs), as one JSON file.
  const BACKUP_PREFIX = 'steep.';
  let pendingBackup = null;
  const hideBackupConfirm = () => { pendingBackup = null; $('#backup-confirm').hidden = true; };

  function exportBackup() {
    const data = {};
    for (let i = 0; i < root.localStorage.length; i++) {
      const k = root.localStorage.key(i);
      if (k && k.startsWith(BACKUP_PREFIX)) data[k] = root.localStorage.getItem(k);
    }
    return { app: 'steep', version: 1, exportedAt: new Date().toISOString(), data };
  }

  // Returns the key -> raw-string map, or throws with a readable message.
  function parseBackup(text) {
    let b;
    try { b = JSON.parse(text); } catch (e) { throw new Error("That file isn't valid JSON."); }
    if (!b || b.app !== 'steep' || typeof b.data !== 'object' || !b.data) throw new Error("That file isn't a Steep backup.");
    const entries = Object.entries(b.data).filter(([k, v]) => k.startsWith(BACKUP_PREFIX) && typeof v === 'string');
    if (!entries.length) throw new Error('That backup is empty.');
    for (const [, v] of entries) JSON.parse(v); // each value must itself be JSON
    return { entries, exportedAt: b.exportedAt };
  }

  function initBackup() {
    const done = $('#backup-done');
    const file = $('#backup-file');

    $('#backup-save').addEventListener('click', () => {
      try {
        const blob = new Blob([JSON.stringify(exportBackup(), null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `steep-backup-${P().dayKey()}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        done.textContent = 'Backup saved. Check your downloads.';
      } catch (e) {
        done.textContent = "Couldn't read saved progress in this browser.";
      }
    });

    $('#backup-load').addEventListener('click', () => { done.textContent = ''; file.value = ''; file.click(); });
    file.addEventListener('change', async () => {
      const f = file.files && file.files[0];
      if (!f) return;
      try {
        pendingBackup = parseBackup(await f.text());
      } catch (e) {
        hideBackupConfirm();
        done.textContent = e.message;
        return;
      }
      const when = pendingBackup.exportedAt ? ` from ${new Date(pendingBackup.exportedAt).toLocaleString()}` : '';
      $('#backup-ask').textContent = `Load the backup${when}? It replaces all progress and settings in this browser.`;
      $('#backup-confirm').hidden = false;
      $('#backup-no').focus();
    });
    $('#backup-no').addEventListener('click', () => { hideBackupConfirm(); $('#backup-load').focus(); });
    $('#backup-yes').addEventListener('click', () => {
      if (!pendingBackup) return;
      try {
        const old = [];
        for (let i = 0; i < root.localStorage.length; i++) {
          const k = root.localStorage.key(i);
          if (k && k.startsWith(BACKUP_PREFIX)) old.push(k);
        }
        old.forEach((k) => root.localStorage.removeItem(k));
        for (const [k, v] of pendingBackup.entries) root.localStorage.setItem(k, v);
      } catch (e) {
        hideBackupConfirm();
        done.textContent = "Couldn't save to this browser's storage.";
        return;
      }
      root.location.reload(); // every module re-reads storage on start
    });
  }

  // ---------- results ----------
  function showResults({ title, score, total, missed, again, scoreText, note }) {
    $('#results-title').textContent = title;
    $('#results-score').textContent = scoreText || `${score} / ${total}`;
    $('#results-note').textContent = note || '';
    $('#results-note').hidden = !note;
    $('#results-accuracy').textContent = `${Math.round((100 * score) / Math.max(total, 1))}% accuracy`;
    const list = $('#results-missed');
    list.innerHTML = '';
    $('#results-missed-wrap').hidden = !missed.length;
    $('#results-clean').hidden = !!missed.length;
    for (const w of missed) {
      const e = root.WORDS.find((x) => x.word === w);
      const li = document.createElement('li');
      li.className = 'missed-item';
      li.innerHTML = `<div><span class="missed-word">${esc(w)}</span> <span class="missed-def">${esc(e.definition)}</span></div>`;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'steep-btn small';
      b.textContent = 'Steep on it';
      b.setAttribute('aria-label', `Steep on it: learn ${w}`);
      b.addEventListener('click', () => root.Steep.learn.open(w));
      li.appendChild(b);
      list.appendChild(li);
    }
    $('#results-again').onclick = again;
    show('results');
  }

  function goHome() {
    root.Steep.quiz.quit();
    root.Steep.blast.stop();
    renderHome();
    show('home');
  }

  // ---------- keyboard ----------
  function onKey(e) {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    if (root.Steep.learn.isOpen) return; // dialog handles Esc itself
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea') return;
    let handled = false;
    if (current === 'quiz') handled = root.Steep.quiz.onKey(e);
    else if (current === 'blast') handled = root.Steep.blast.onKey(e);
    if (handled) e.preventDefault();
  }

  function init() {
    P().load();
    root.Steep.prefs.load();
    loadTiers();
    root.Steep.learn.init();
    root.Steep.blast.init();
    root.Steep.bank.init();
    root.Steep.cats.init();
    initSettings();
    renderGameOptions();
    renderTiers();
    renderHome();

    $('#start-sentence').addEventListener('click', () =>
      root.Steep.quiz.start({ pool: poolForTiers(), label: 'Sentence Fill', mode: 'sentence' }));
    $('#start-match').addEventListener('click', () =>
      root.Steep.quiz.start({ pool: poolForTiers(), label: 'Definition Match', mode: 'match' }));
    $('#start-trouble').addEventListener('click', showTrouble);
    $('#start-bank').addEventListener('click', () => root.Steep.bank.show());
    $('#start-cats').addEventListener('click', () => root.Steep.cats.showList());
    $('#bank-home').addEventListener('click', goHome);
    $('#trouble-home').addEventListener('click', goHome);
    $('#trouble-practice').addEventListener('click', practiceTrouble);
    $('#trouble-start').addEventListener('click', () =>
      root.Steep.quiz.start({ pool: poolForTiers(), label: 'Sentence Fill', mode: 'sentence' }));
    $('#start-blast').addEventListener('click', () => root.Steep.blast.start({ pool: poolForTiers() }));
    $('#blast-home').addEventListener('click', goHome);
    $('#quiz-next').addEventListener('click', () => root.Steep.quiz.next());
    $('#quiz-home').addEventListener('click', goHome);
    $('#results-home').addEventListener('click', goHome);
    document.addEventListener('keydown', onKey);
    if (!P().storageOk) $('#storage-note').hidden = false;
    show('home');
  }

  root.Steep.main = { show, showResults, goHome, renderHome, troubleWords, poolForTiers, showTrouble, TIERS };
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  }
})(typeof window !== 'undefined' ? window : globalThis);
