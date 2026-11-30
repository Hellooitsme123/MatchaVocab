// Steep: Word Bank. Search every word, filter by status, open any word's study card.
(function (root) {
  'use strict';
  const P = () => root.Steep.progress;
  const U = () => root.Steep.util;
  const $ = (sel) => document.querySelector(sel);

  const FILTERS = [
    { id: 'all', label: 'All' },
    { id: 'new', label: 'New' },
    { id: 'learning', label: 'Learning' },
    { id: 'trouble', label: 'Trouble' },
    { id: 'familiar', label: 'Familiar' },
    { id: 'easy', label: 'Too easy' },
  ];
  const STATUS_LABEL = { new: 'New', learning: 'Learning', trouble: 'Trouble', familiar: 'Familiar' };
  let filter = 'all';

  // Search: words starting with the query first, then words containing it, then definition/synonym matches.
  function search(words, query, which = 'all') {
    const q = query.trim().toLowerCase();
    const keep = (e) => {
      if (which === 'all') return true;
      if (which === 'easy') return !!(P().peek(e.word) || {}).tooEasy;
      return P().status(e.word) === which;
    };
    const scored = [];
    for (const e of words) {
      if (!keep(e)) continue;
      let rank;
      if (!q) rank = 0;
      else if (e.word.startsWith(q)) rank = 0;
      else if (e.word.includes(q)) rank = 1;
      else if (e.definition.toLowerCase().includes(q) || e.synonyms.some((s) => s.toLowerCase().includes(q))) rank = 2;
      else continue;
      scored.push({ e, rank });
    }
    return scored.sort((a, b) => a.rank - b.rank || a.e.word.localeCompare(b.e.word)).map((x) => x.e);
  }

  // One-line record for a word, shared with the study card.
  function recordText(word, now = Date.now()) {
    const s = P().peek(word);
    if (!s || !s.seen) return 'Not practiced yet.';
    const pct = Math.round((100 * s.correct) / s.seen);
    return `Seen ${s.seen}×, ${pct}% right, ${s.streak} right in a row now. Last practiced ${ago(s.lastSeen, now)}.`;
  }

  function ago(t, now = Date.now()) {
    const days = Math.round((new Date(P().dayKey(now)) - new Date(P().dayKey(t))) / 86400000);
    if (days <= 0) return 'today';
    if (days === 1) return 'yesterday';
    return `${days} days ago`;
  }

  function renderFilters() {
    const box = $('#bank-filters');
    box.innerHTML = FILTERS.map((f) => `
      <label class="filter-pill"><input type="radio" name="bank-filter" value="${f.id}"${f.id === filter ? ' checked' : ''}><span>${f.label}</span></label>`).join('');
    box.querySelectorAll('input').forEach((i) => i.addEventListener('change', () => { filter = i.value; render(); }));
  }

  function render() {
    const q = $('#bank-q').value;
    const list = search(root.WORDS, q, filter);
    const tiers = root.Steep.main.TIERS;
    const ul = $('#bank-list');
    ul.innerHTML = '';
    for (const e of list) {
      const st = P().status(e.word);
      const easy = (P().peek(e.word) || {}).tooEasy;
      const tier = tiers.find((t) => t.id === e.tier);
      const li = document.createElement('li');
      li.innerHTML = `<button type="button" class="bank-row" data-word="${U().esc(e.word)}">
          <span class="bank-head">
            <span class="bank-word">${U().esc(e.word)}</span>
            <span class="bank-pos">${U().esc(e.pos)}, ${tier ? tier.name : ''}</span>
            <span class="status status-${st}">${STATUS_LABEL[st]}</span>${easy ? '<span class="status status-easy">Too easy</span>' : ''}
          </span>
          <span class="bank-def">${U().esc(e.definition)}</span>
          <span class="bank-record">${recordText(e.word)}</span>
        </button>`;
      li.firstElementChild.addEventListener('click', () => openCard(e.word));
      ul.appendChild(li);
    }
    const n = list.length;
    $('#bank-count').textContent = n
      ? `${n} ${n === 1 ? 'word' : 'words'}${q.trim() ? ` matching “${q.trim()}”` : ''}. Choose one to open its card.`
      : `No words match${q.trim() ? ` “${q.trim()}”` : ''} under ${FILTERS.find((f) => f.id === filter).label}. Try fewer letters, or show All.`;
  }

  function openCard(word) {
    root.Steep.learn.open(word, {
      onClose: () => {
        render(); // the card can change a word's too-easy flag
        const row = [...document.querySelectorAll('.bank-row')].find((b) => b.dataset.word === word);
        (row || $('#bank-q')).focus();
      },
    });
  }

  function show() {
    renderFilters();
    render();
    root.Steep.main.show('bank');
  }

  function init() {
    const input = $('#bank-q');
    input.addEventListener('input', render);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const first = document.querySelector('.bank-row');
        if (first) { e.preventDefault(); openCard(first.dataset.word); }
      }
    });
  }

  root.Steep = root.Steep || {};
  root.Steep.bank = { show, init, search, recordText, render };
})(typeof window !== 'undefined' ? window : globalThis);
