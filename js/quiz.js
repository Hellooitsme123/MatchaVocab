// Steep: Sentence Fill and Definition Match rounds. Spec §4a/4b.
(function (root) {
  'use strict';
  const P = () => root.Steep.progress;
  const U = () => root.Steep.util;

  const ROUND_LENGTH = 15;
  const ALT_SENSE_CHANCE = 0.25;
  const CURVEBALL_CHANCE = 0.2;
  const CURVEBALL_STREAK = 2;

  // Words close enough in meaning that one could fit another's sentence: never offered together.
  const CONFUSABLE = [
    ['berate', 'chide', 'castigate', 'deride', 'denigrate', 'deprecate', 'admonish', 'denounce'],
    ['mitigate', 'palliate', 'assuage', 'placate', 'abate', 'attenuate', 'ameliorate'],
    ['rectify', 'ameliorate'],
    ['attenuate', 'debilitate'],
    ['elicit', 'evoke', 'induce', 'engender'],
    ['adamant', 'intransigent', 'obdurate', 'recalcitrant', 'obstinate'],
    ['paucity', 'dearth', 'modicum'],
    ['modicum', 'vestige'],
    ['plethora', 'surfeit', 'copious', 'lavish'],
    ['exorbitant', 'lavish'],
    ['candid', 'ingenuous'],
    ['usurp', 'supplant'],
    ['capricious', 'mercurial'],
    ['ephemeral', 'sporadic', 'transient'],
    ['erratic', 'sporadic'],
    ['obsequious', 'sycophant'],
    ['laconic', 'reticence'],
    ['belligerent', 'truculent', 'disputatious'],
    ['nebulous', 'equivocal', 'enigmatic', 'inscrutable', 'abstruse', 'cryptic', 'esoteric', 'ambiguous'],
    ['augment', 'bolster'],
    ['benevolent', 'magnanimous'],
    ['complacent', 'nonchalant'],
    ['concede', 'acquiesce', 'relinquish'],
    ['conscientious', 'meticulous', 'assiduous'],
    ['cynical', 'incredulous'],
    ['equitable', 'dispassionate'],
    ['exemplary', 'laudable'],
    ['flamboyant', 'histrionic'],
    ['hamper', 'inhibit'],
    ['inert', 'stagnant'],
    ['oblivious', 'unwitting'],
    ['pragmatic', 'utilitarian', 'expedient', 'judicious'],
    ['shrewd', 'sagacious', 'judicious', 'incisive'],
    ['rampant', 'ubiquitous'],
    ['chicanery', 'sophistry'],
    ['didactic', 'sanctimonious'],
    ['prosaic', 'vapid', 'mundane', 'trite'],
    ['rescind', 'abrogate'],
    ['irascible', 'peevish'],
    ['officious', 'peremptory'],
    ['indolent', 'lackadaisical'],
    // 450-word expansion
    ['tirade', 'diatribe', 'invective', 'harangue', 'polemic'],
    ['censure', 'rebuke', 'castigate', 'berate', 'chide', 'admonish', 'decry', 'denounce', 'deprecate'],
    ['vilify', 'denigrate', 'deride', 'derogatory', 'disparage', 'calumny'],
    ['exonerate', 'exculpate', 'vindicate'],
    ['specious', 'spurious', 'fallacious', 'sophistry', 'plausible'],
    ['mendacious', 'duplicity', 'perfidious', 'disingenuous', 'prevaricate', 'equivocal'],
    ['nascent', 'inchoate', 'burgeon', 'rudimentary'],
    ['evanescent', 'ephemeral', 'transient'],
    ['propitious', 'auspicious', 'fortuitous'],
    ['proclivity', 'propensity', 'penchant', 'inclination'],
    ['garrulous', 'loquacious', 'verbose', 'grandiloquent'],
    ['parsimonious', 'frugal', 'penurious'],
    ['munificent', 'magnanimous', 'benevolent', 'lavish', 'prodigal', 'opulent'],
    ['phlegmatic', 'stoic', 'nonchalant', 'equanimity'],
    ['craven', 'pusillanimous'],
    ['audacious', 'intrepid', 'temerity', 'impetuous'],
    ['mollify', 'placate', 'assuage', 'conciliatory'],
    ['morose', 'lugubrious', 'maudlin', 'somber', 'despondent'],
    ['banal', 'hackneyed', 'trite', 'prosaic', 'platitude', 'mundane'],
    ['succinct', 'laconic', 'terse'],
    ['tacit', 'implicit'],
    ['skeptical', 'cynical', 'incredulous', 'dubious', 'wary'],
    ['conjecture', 'speculate', 'surmise', 'posit', 'hypothetical'],
    ['insular', 'provincial', 'myopic'],
    ['vacillate', 'ambivalent', 'equivocal'],
    ['abjure', 'recant', 'repudiate', 'relinquish'],
    ['demur', 'gainsay', 'refute', 'impugn'],
    ['capitulate', 'acquiesce', 'concede'],
    ['diminish', 'abate', 'attenuate', 'mitigate'],
    ['exacerbate', 'aggravate'],
    ['meager', 'dearth', 'paucity', 'modicum'],
    ['pervasive', 'ubiquitous', 'rampant'],
    ['petulant', 'peevish', 'querulous', 'irascible'],
    ['puerile', 'fatuous', 'jejune'],
    ['probity', 'integrity', 'scrupulous'],
    ['aloof', 'diffident', 'reticence'],
    ['contrite', 'compunction'],
    ['dogmatic', 'obstinate', 'intransigent'],
    ['archaic', 'obsolete', 'anachronism'],
    ['eminent', 'venerable'],
    ['enervate', 'debilitate', 'lethargic', 'torpor'],
    ['rapacious', 'avarice', 'insatiable'],
    ['apocryphal', 'spurious'],
    ['opprobrium', 'ignominious'],
    ['approbation', 'laudable', 'endorse', 'extol'],
    ['indignant', 'implacable', 'vehement', 'rancor', 'enmity', 'acrimony'],
    ['fecund', 'prolific'],
    ['zenith', 'epitome'],
    ['cursory', 'perfunctory', 'desultory'],
    ['austere', 'ascetic'],
  ];
  const confusableWith = (a, b) => CONFUSABLE.some((g) => g.includes(a) && g.includes(b));

  function shuffle(arr, rand = Math.random) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // 3 wrong choices: same tier + same part of speech first, then other chosen tiers, then any POS.
  // avoid: extra words to keep out (a curveball's alt meaning can fit words the main meaning doesn't).
  function pickDistractors(entry, pos, pool, all, rand = Math.random, avoid = []) {
    const ok = (e) => e.word !== entry.word && !avoid.includes(e.word) &&
      !confusableWith(e.word, entry.word) &&
      !entry.synonyms.includes(e.word) && !e.synonyms.includes(entry.word);
    const tiers = [
      all.filter((e) => ok(e) && e.pos === pos && e.tier === entry.tier),
      pool.filter((e) => ok(e) && e.pos === pos),
      all.filter((e) => ok(e) && e.pos === pos),
      all.filter((e) => ok(e)),
    ];
    const chosen = [];
    for (const group of tiers) {
      for (const e of shuffle(group, rand)) {
        if (chosen.length === 3) break;
        if (!chosen.includes(e) && !chosen.some((c) => confusableWith(c.word, e.word))) chosen.push(e);
      }
      if (chosen.length === 3) break;
    }
    return chosen;
  }

  // Builds one Sentence Fill question. Pure apart from advancing the sentence cycle.
  function buildSentenceQuestion(entry, pool, all, rand = Math.random) {
    let sentence, pos = entry.pos, altSense = null;
    if (entry.altSenses && entry.altSenses.length && rand() < ALT_SENSE_CHANCE) {
      altSense = entry.altSenses[Math.floor(rand() * entry.altSenses.length)];
      sentence = altSense.sentence;
      pos = altSense.pos || entry.pos;
    } else {
      sentence = entry.sentences[P().nextSentenceIndex(entry.word, entry.sentences.length)];
    }
    const form = U().markedForm(sentence);
    const choices = shuffle([entry, ...pickDistractors(entry, pos, pool, all, rand)], rand);
    return {
      kind: 'sentence',
      entry,
      sentence,
      anyForm: form.toLowerCase() !== entry.word,
      altSense,
      choices: choices.map((e) => e.word),
      answer: entry.word,
    };
  }

  // Builds one Definition Match question.
  // dir 'word': show the word, choose its definition. dir 'def': show the definition, choose the word.
  // curveball (dir 'def' only): the prompt is one of the word's second meanings; wrong choices skip that
  // meaning's `avoid` words, so there is still exactly one right answer.
  function buildMatchQuestion(entry, pool, all, rand = Math.random, dir = rand() < 0.5 ? 'word' : 'def', curveball = false) {
    const alts = entry.altSenses || [];
    const altSense = curveball && dir === 'def' && alts.length ? alts[Math.floor(rand() * alts.length)] : null;
    const pos = altSense ? altSense.pos || entry.pos : entry.pos;
    const picked = shuffle([entry, ...pickDistractors(entry, pos, pool, all, rand, altSense ? altSense.avoid || [] : [])], rand);
    return {
      kind: 'match',
      dir,
      entry,
      altSense,
      prompt: altSense ? altSense.definition : entry.definition,
      pos,
      choices: picked.map((e) => e.word),
      labels: picked.map((e) => (dir === 'word' ? e.definition : e.word)),
      answer: entry.word,
    };
  }

  // A curveball only comes once the main meaning is known: right at least CURVEBALL_STREAK times in a row.
  function curveballFor(entry, rand = Math.random) {
    if (!(entry.altSenses && entry.altSenses.length)) return false;
    if (root.Steep.prefs && !root.Steep.prefs.get('curveballs')) return false;
    const s = P().peek(entry.word);
    return !!s && s.streak >= CURVEBALL_STREAK && rand() < CURVEBALL_CHANCE;
  }

  // ---------------- UI ----------------
  let round = null;
  const $ = (sel) => document.querySelector(sel);

  function start({ pool, label, mode = 'sentence', poolFn = null, title = null }) {
    const all = root.WORDS;
    round = {
      mode, label, title, pool, all, poolFn, cleared: [], newFamiliar: [],
      total: Math.min(root.Steep.prefs ? root.Steep.prefs.get('roundLength') : ROUND_LENGTH, Math.max(pool.length, 1)), // no word twice in one round
      index: 0, score: 0, missed: [], recent: [], q: null, answered: false,
    };
    root.Steep.main.show('quiz');
    next();
  }

  function next() {
    if (!round) return;
    if (round.index >= round.total) return finish();
    const entry = P().pick(round.pool, round.recent);
    round.recent.push(entry.word);
    if (round.mode === 'match') {
      const dir = matchDir() || (Math.random() < 0.5 ? 'word' : 'def');
      round.q = buildMatchQuestion(entry, round.pool, round.all, Math.random, dir, dir === 'def' && curveballFor(entry));
    } else {
      round.q = buildSentenceQuestion(entry, round.pool, round.all);
    }
    round.answered = false;
    round.index += 1;
    render();
  }

  // Definition Match direction from Game options; undefined = pick at random.
  function matchDir() {
    const d = root.Steep.prefs && root.Steep.prefs.get('matchDirection');
    return d === 'word' || d === 'def' ? d : undefined;
  }

  function render() {
    const { q } = round;
    $('#quiz-label').textContent = round.label;
    $('#quiz-count').textContent = `${round.index} of ${round.total}`;
    renderWhisk(round.index - 1, round.total);

    const prompt = $('#quiz-prompt');
    const ask = $('#quiz-ask');
    const notes = [];
    if (q.kind === 'match') {
      ask.hidden = false;
      if (q.dir === 'word') {
        ask.textContent = 'Which meaning fits this word?';
        prompt.className = 'prompt prompt-word';
        prompt.innerHTML = `<span class="match-word">${U().brushed(q.entry.word)}</span> <span class="match-pos">${U().esc(q.entry.pos)}</span>`;
      } else {
        ask.textContent = `Which word has this meaning? (${q.pos})`;
        prompt.className = 'prompt prompt-def';
        prompt.textContent = q.prompt;
        if (q.altSense) notes.push('Curveball: this is a less common meaning of a word you know.');
      }
    } else {
      ask.hidden = true;
      prompt.className = 'prompt';
      prompt.innerHTML = U().blankSentence(q.sentence);
      if (q.altSense) notes.push('This sentence uses a less common meaning of the word.');
      if (q.anyForm) notes.push('The word may appear in another form here, such as -ed or -ing.');
    }
    $('#quiz-note').textContent = notes.join(' ');
    $('#quiz-note').hidden = !notes.length;

    const list = $('#quiz-choices');
    list.innerHTML = '';
    const defs = q.kind === 'match' && q.dir === 'word';
    list.classList.toggle('is-defs', defs);
    q.choices.forEach((w, i) => {
      const label = q.labels ? q.labels[i] : w;
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'choice';
      b.dataset.word = w;
      b.innerHTML = `<span class="choice-key" aria-hidden="true">${i + 1}</span><span class="${defs ? 'choice-def' : 'choice-word'}">${U().esc(label)}</span><span class="choice-mark" aria-hidden="true"></span>`;
      b.setAttribute('aria-label', `${i + 1}: ${label}`);
      b.addEventListener('click', () => answer(w));
      li.appendChild(b);
      list.appendChild(li);
    });

    const fb = $('#quiz-feedback');
    fb.hidden = true;
    fb.className = 'feedback';
    $('#quiz-next').hidden = true;
    const first = list.querySelector('button');
    if (first && document.activeElement && document.activeElement.closest('#screen-quiz')) first.focus();
  }

  function renderWhisk(done, total) {
    const bar = $('#quiz-whisk');
    bar.setAttribute('aria-valuenow', String(done));
    bar.setAttribute('aria-valuemax', String(total));
    bar.style.setProperty('--steps', String(total));
    bar.style.setProperty('--fill', String(done / total));
  }

  function answer(word) {
    if (!round || round.answered) return;
    round.answered = true;
    const { q } = round;
    const ok = word === q.answer;
    const before = P().peek(q.answer) || {};
    const wasTrouble = P().isTrouble(q.answer);
    const s = P().record(q.answer, ok);
    if (wasTrouble && !P().isTrouble(q.answer)) round.cleared.push(q.answer);
    if (!before.familiar && s.familiar) round.newFamiliar.push(q.answer);
    if (ok) round.score += 1;
    else if (!round.missed.includes(q.answer)) round.missed.push(q.answer);

    document.querySelectorAll('#quiz-choices .choice').forEach((b) => {
      b.disabled = true;
      const w = b.dataset.word;
      if (w === q.answer) {
        b.classList.add('is-correct');
        b.querySelector('.choice-mark').innerHTML = U().icon('check');
      } else if (w === word) {
        b.classList.add('is-wrong');
        b.querySelector('.choice-mark').innerHTML = U().icon('cross');
      }
    });
    $('#quiz-prompt').querySelector('.blank')?.classList.add('is-filled', ok ? 'ok' : 'no');
    if (ok) $('#quiz-whisk-icon').classList.remove('wiggle'), void $('#quiz-whisk-icon').offsetWidth, $('#quiz-whisk-icon').classList.add('wiggle');
    renderWhisk(round.index, round.total);
    showFeedback(ok, s, word);
  }

  function showFeedback(ok, s, picked) {
    const { q } = round;
    const e = q.entry;
    const def = q.altSense ? q.altSense.definition : e.definition;
    const fb = $('#quiz-feedback');
    fb.className = `feedback ${ok ? 'is-correct' : 'is-wrong'}`;
    const head = ok
      ? `${U().icon('check')}<span>Correct.</span>`
      : q.kind === 'match' && q.dir === 'word'
        ? `${U().icon('cross')}<span>Not that one. The right meaning is marked.</span>`
        : `${U().icon('cross')}<span>The answer is <strong>${U().esc(q.answer)}</strong>.</span>`;
    // In Definition Match the definition is already on screen, so show the word used in a sentence instead.
    const detail = q.kind === 'match'
      ? `${q.altSense ? `<p class="feedback-def">Its usual meaning: ${U().esc(e.definition)}</p>` : ''}<p class="feedback-def">${U().highlightSentence(q.altSense ? q.altSense.sentence : e.sentences[0])}</p>`
      : `<p class="feedback-def"><em>${U().esc(q.answer)}</em> (${U().esc(q.altSense && q.altSense.pos || e.pos)}): ${U().esc(def)}</p>`;
    fb.innerHTML = `
      <p class="feedback-head">${head}</p>
      ${detail}
      <div class="feedback-actions"></div>
      ${compareList(q, picked)}`;
    const actions = fb.querySelector('.feedback-actions');

    if (!ok && s.misses >= 2) {
      const b = button('steep-btn', `🍵 Steep on it: learn “${q.answer}”`, () => openStudy(q.answer));
      actions.appendChild(b);
    }
    if (ok) {
      const b = button('ghost-btn', s.tooEasy ? 'Marked too easy (undo)' : 'Too easy', () => {
        const on = !P().peek(q.answer).tooEasy;
        P().setTooEasy(q.answer, on);
        b.textContent = on ? 'Marked too easy (undo)' : 'Too easy';
        b.setAttribute('aria-pressed', String(on));
      });
      b.setAttribute('aria-pressed', String(!!s.tooEasy));
      b.title = 'Show this word less often';
      actions.appendChild(b);
    }
    fb.hidden = false;
    const nextBtn = $('#quiz-next');
    nextBtn.hidden = false;
    nextBtn.textContent = round.index >= round.total ? 'See results' : 'Next';
    (actions.querySelector('.steep-btn') || nextBtn).focus();
  }

  // "What do the other choices mean?": every choice with its definition, collapsed by default.
  function compareList(q, picked) {
    const rows = q.choices.map((w) => {
      const e = root.WORDS.find((x) => x.word === w);
      const isAnswer = w === q.answer;
      const def = isAnswer && q.altSense ? q.altSense.definition : e.definition;
      const pos = isAnswer && q.altSense && q.altSense.pos || e.pos;
      const tag = isAnswer ? `${U().icon('check')}<span class="sr-only">right answer</span>`
        : w === picked ? `${U().icon('cross')}<span class="sr-only">your pick</span>` : '';
      return `<li class="${isAnswer ? 'is-answer' : w === picked ? 'is-picked' : ''}"><span class="compare-tag">${tag}</span>` +
        `<span><strong>${U().esc(w)}</strong> <span class="compare-pos">${U().esc(pos)}</span> ${U().esc(def)}</span></li>`;
    }).join('');
    return `<details class="compare"><summary>What do the other choices mean?</summary><ul class="compare-list">${rows}</ul></details>`;
  }

  function button(cls, text, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.textContent = text;
    b.addEventListener('click', onClick);
    return b;
  }

  function openStudy(word) {
    root.Steep.learn.open(word, { onClose: () => $('#quiz-next').focus() });
  }

  function finish() {
    const r = round;
    round = null;
    root.Steep.main.showResults({
      title: r.title || r.label, // e.g. a category name: shown on results only, never during questions
      score: r.score,
      total: r.total,
      missed: r.missed,
      note: roundNote(r),
      again: () => {
        // a Trouble round starts again from the words still in trouble
        const pool = r.poolFn ? r.poolFn() : r.pool;
        if (!pool.length) return root.Steep.main.showTrouble();
        start({ pool, label: r.label, mode: r.mode, poolFn: r.poolFn, title: r.title });
      },
    });
  }

  function roundNote(r) {
    const list = (words) => words.map((w) => `“${w}”`).join(', ');
    const parts = [];
    if (r.cleared.length) parts.push(`Cleared from Trouble Words: ${list(r.cleared)}.`);
    if (r.newFamiliar.length) parts.push(`Now familiar: ${list(r.newFamiliar)}.`);
    return parts.join(' ');
  }

  function onKey(e) {
    if (!round) return false;
    if (!round.answered && /^[1-4]$/.test(e.key)) {
      const w = round.q.choices[Number(e.key) - 1];
      if (w) { answer(w); return true; }
    }
    const onOtherControl = e.target.closest && e.target.closest('button, summary, a, details') && e.target !== $('#quiz-next');
    if (round.answered && e.key === 'Enter' && !onOtherControl) {
      next();
      return true;
    }
    return false;
  }

  function quit() {
    round = null;
  }

  root.Steep = root.Steep || {};
  root.Steep.quiz = {
    start, next, onKey, quit, answer,
    buildSentenceQuestion, buildMatchQuestion, curveballFor, pickDistractors, confusableWith, shuffle,
    get active() { return !!round; },
    _round: () => round,
  };
})(typeof window !== 'undefined' ? window : globalThis);
