// Steep: categories. Progress by topic and practice by topic.
// A category's name is never shown during a question (it would hint at the answer): practice rounds are
// labelled with the mode only, and wrong choices still come from the whole bank, not the category.
(function (root) {
  'use strict';
  const P = () => root.Steep.progress;
  const U = () => root.Steep.util;
  const $ = (sel) => document.querySelector(sel);
  let currentId = null;

  const list = () => root.CATEGORIES || [];
  const wordsIn = (id) => root.WORDS.filter((w) => (w.categories || []).includes(id));
  const byId = (id) => list().find((c) => c.id === id);

  // new = never seen; practicing = seen but not familiar (trouble included); mastered = every word familiar.
  function progressFor(id) {
    const words = wordsIn(id);
    const n = { total: words.length, familiar: 0, practicing: 0, fresh: 0, trouble: 0 };
    for (const w of words) {
      const st = P().status(w.word);
      if (st === 'familiar') n.familiar += 1;
      else if (st === 'new') n.fresh += 1;
      else n.practicing += 1;
      if (st === 'trouble') n.trouble += 1;
    }
    n.mastered = n.total > 0 && n.familiar === n.total;
    return n;
  }

  const masteredCount = () => list().filter((c) => progressFor(c.id).mastered).length;

  function bar(n) {
    const pct = (x) => `${((100 * x) / Math.max(n.total, 1)).toFixed(2)}%`;
    return `<span class="cat-bar" role="img" aria-label="${n.familiar} familiar, ${n.practicing} practicing, ${n.fresh} new, out of ${n.total}">
      <span class="seg seg-familiar" style="width:${pct(n.familiar)}"></span><span class="seg seg-practicing" style="width:${pct(n.practicing)}"></span></span>`;
  }

  function summary(n) {
    if (n.mastered) return `All ${n.total} familiar`;
    return `${n.familiar} of ${n.total} familiar${n.practicing ? `, ${n.practicing} practicing` : ''}`;
  }

  // ---------- list ----------
  function renderList() {
    const grid = $('#cats-grid');
    grid.innerHTML = '';
    for (const c of list()) {
      const n = progressFor(c.id);
      const li = document.createElement('li');
      li.innerHTML = `<button type="button" class="cat-tile${n.mastered ? ' is-mastered' : ''}">
          <span class="cat-name">${U().esc(c.name)}</span>
          ${n.mastered ? `<span class="cat-mastered">${U().icon('cup')}Mastered</span>` : ''}
          ${bar(n)}
          <span class="cat-summary">${summary(n)}</span>
        </button>`;
      li.firstElementChild.addEventListener('click', () => showDetail(c.id));
      grid.appendChild(li);
    }
    const m = masteredCount();
    $('#cats-intro').textContent = `${m} of ${list().length} categories mastered. A category is mastered when every word in it is familiar: right 5 times in a row, across at least 2 days.`;
  }

  function showList() {
    root.Steep.quiz.quit();
    root.Steep.blast.stop();
    renderList();
    root.Steep.main.show('cats');
  }

  // ---------- one category ----------
  const STATUS_LABEL = { new: 'New', learning: 'Learning', trouble: 'Trouble', familiar: 'Familiar' };
  const ORDER = { trouble: 0, learning: 1, new: 2, familiar: 3 };

  function renderDetail() {
    const c = byId(currentId);
    if (!c) return;
    const n = progressFor(c.id);
    $('#cat-title').textContent = c.name;
    $('#cat-progress').innerHTML = `${bar(n)}<span class="cat-summary">${summary(n)}${n.trouble ? `. ${n.trouble} in Trouble Words` : ''}.</span>`;
    $('#cat-mastered').hidden = !n.mastered;
    const ul = $('#cat-words');
    ul.innerHTML = '';
    const words = wordsIn(c.id).sort((a, b) =>
      ORDER[P().status(a.word)] - ORDER[P().status(b.word)] || a.word.localeCompare(b.word));
    for (const e of words) {
      const st = P().status(e.word);
      const li = document.createElement('li');
      li.innerHTML = `<button type="button" class="bank-row" data-word="${U().esc(e.word)}">
          <span class="bank-head"><span class="bank-word">${U().esc(e.word)}</span>
          <span class="bank-pos">${U().esc(e.pos)}</span><span class="status status-${st}">${STATUS_LABEL[st]}</span></span>
          <span class="bank-def">${U().esc(e.definition)}</span>
        </button>`;
      li.firstElementChild.addEventListener('click', () => root.Steep.learn.open(e.word, {
        onClose: () => {
          renderDetail();
          const row = [...document.querySelectorAll('#cat-words .bank-row')].find((b) => b.dataset.word === e.word);
          if (row) row.focus();
        },
      }));
      ul.appendChild(li);
    }
  }

  function showDetail(id) {
    currentId = id;
    root.Steep.quiz.quit();
    root.Steep.blast.stop();
    renderDetail();
    root.Steep.main.show('cat');
  }

  // Practice: the round's on-screen label is the mode name only; the results title names the category.
  function practice(mode) {
    const c = byId(currentId);
    const pool = wordsIn(currentId);
    if (!c || !pool.length) return;
    const title = (label) => `${c.name}: ${label}`;
    if (mode === 'blast') root.Steep.blast.start({ pool, title: title('Blast') });
    else {
      const label = mode === 'match' ? 'Definition Match' : 'Sentence Fill';
      root.Steep.quiz.start({ pool, label, mode, title: title(label) });
    }
  }

  function init() {
    $('#cats-home').addEventListener('click', () => root.Steep.main.goHome());
    $('#cat-back').addEventListener('click', showList);
    document.querySelectorAll('[data-cat-practice]').forEach((b) =>
      b.addEventListener('click', () => practice(b.dataset.catPractice)));
  }

  root.Steep = root.Steep || {};
  root.Steep.cats = { init, showList, showDetail, progressFor, masteredCount, wordsIn, list };
})(typeof window !== 'undefined' ? window : globalThis);
