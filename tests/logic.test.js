// Logic tests for Steep (no browser needed): node tests/logic.test.js
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const store = {};
const ctx = {
  localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
  console,
};
ctx.window = ctx;
vm.createContext(ctx);
for (const f of ['js/words.js', 'js/progress.js', 'js/prefs.js', 'js/learn.js', 'js/quiz.js', 'js/blast.js', 'js/bank.js', 'js/categories.js', 'js/main.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
}
const { WORDS, Steep } = ctx;
const P = Steep.progress, Q = Steep.quiz;
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log(`ok  ${name}`); };

test('every sentence has exactly one marked word', () => {
  for (const w of WORDS) for (const s of [...w.sentences, ...(w.altSenses || []).map((a) => a.sentence)]) {
    assert.strictEqual((s.match(/\*[^*]+\*/g) || []).length, 1, `${w.word}: ${s}`);
  }
});

test('blanked sentence hides the word until answered', () => {
  const html = Steep.util.blankSentence('A *laconic* reply.');
  assert.ok(html.includes('class="blank"') && html.includes('blank-word">laconic<'));
  assert.ok(!Steep.util.blankSentence('A <b> *x* test').includes('<b>'), 'escapes HTML');
});

test('distractors: 3 distinct, same tier and part of speech, never confusable or synonyms', () => {
  for (const t of [1, 2, 3]) {
    const pool = WORDS.filter((w) => w.tier === t);
    for (const e of pool) {
      for (let i = 0; i < 20; i++) {
        const d = Q.pickDistractors(e, e.pos, pool, WORDS);
        assert.strictEqual(d.length, 3, e.word);
        assert.strictEqual(new Set(d.map((x) => x.word)).size, 3);
        for (const x of d) {
          assert.notStrictEqual(x.word, e.word);
          assert.strictEqual(x.pos, e.pos, `${e.word} got ${x.word} (${x.pos})`);
          assert.strictEqual(x.tier, e.tier, `${e.word} got ${x.word} from tier ${x.tier}`);
          assert.ok(!Q.confusableWith(x.word, e.word), `${e.word} vs ${x.word}`);
          assert.ok(!e.synonyms.includes(x.word) && !x.synonyms.includes(e.word));
        }
      }
    }
  }
});

test('questions cycle through the 3 sentences in order', () => {
  P.reset();
  const e = WORDS.find((w) => !w.altSenses);
  const seen = [0, 1, 2, 3].map(() => Q.buildSentenceQuestion(e, WORDS, WORDS, () => 0.99).sentence);
  assert.strictEqual(JSON.stringify(seen.slice(0, 3)), JSON.stringify(e.sentences));
  assert.strictEqual(seen[3], e.sentences[0]);
});

test('alt senses are used about 1 in 4 times, only for words that have them', () => {
  P.reset();
  const e = WORDS.find((w) => w.altSenses);
  let alt = 0;
  for (let i = 0; i < 4000; i++) if (Q.buildSentenceQuestion(e, WORDS, WORDS).altSense) alt++;
  assert.ok(alt > 800 && alt < 1200, `alt used ${alt}/4000`);
  const q = Q.buildSentenceQuestion(e, WORDS, WORDS, () => 0.1);
  assert.strictEqual(q.sentence, e.altSenses[0].sentence);
});

test('inflected forms: base-form choices plus an "(any form)" note', () => {
  const inflected = [];
  for (const w of WORDS) for (const s of [...w.sentences, ...(w.altSenses || []).map((a) => a.sentence)]) {
    if (Steep.util.markedForm(s).toLowerCase() !== w.word) inflected.push(`${w.word}: ${Steep.util.markedForm(s)}`);
  }
  assert.deepStrictEqual(inflected, ['discern: discerning'], 'only one inflected sentence in the bank');
  const e = WORDS.find((w) => w.word === 'discern');
  const q = Q.buildSentenceQuestion(e, WORDS, WORDS, () => 0.1); // forces the alt sentence
  assert.ok(q.anyForm && q.altSense);
  assert.ok(q.choices.includes('discern'), 'choices show the base word');
  assert.ok(Steep.util.blankSentence(q.sentence).includes('blank-word">discerning<'), 'blank reveals the form used');
});

test('steep-on-it threshold: 2nd miss makes misses >= 2 and the word a trouble word', () => {
  P.reset();
  assert.strictEqual(P.record('laconic', false).misses, 1);
  assert.ok(!P.isTrouble('laconic'));
  assert.strictEqual(P.record('laconic', false).misses, 2);
  assert.ok(P.isTrouble('laconic'));
});

test('trouble word leaves the list after 3 correct in a row; a miss brings it back', () => {
  P.record('laconic', true); P.record('laconic', true);
  assert.ok(P.isTrouble('laconic'));
  P.record('laconic', true);
  assert.ok(!P.isTrouble('laconic'));
  assert.strictEqual(P.stats('laconic').misses, 2, 'miss history kept');
  P.record('laconic', false);
  assert.ok(P.isTrouble('laconic'));
});

test('familiar needs 5 correct in a row across 2+ days', () => {
  P.reset();
  const day = 86400000, t0 = Date.UTC(2026, 10, 1, 12);
  for (let i = 0; i < 5; i++) P.record('candid', true, t0 + i * 1000);
  assert.ok(!P.stats('candid').familiar, 'same day is not enough');
  P.record('candid', true, t0 + day);
  assert.ok(P.stats('candid').familiar);
  P.record('candid', false, t0 + day + 1);
  assert.ok(!P.stats('candid').familiar, 'a miss removes it');
});

test('weights: unseen 3, misses raise, familiar/too-easy/first-try lower, importance and staleness raise', () => {
  P.reset();
  const now = Date.now();
  const e = { word: 'candid', importance: 1 };
  assert.strictEqual(P.weight(e, now), 3);
  assert.strictEqual(P.weight({ ...e, importance: 3 }, now), 4.5);
  P.record('candid', false, now); P.record('candid', false, now);
  assert.strictEqual(P.weight(e, now), 7);            // 3 + 2*2
  for (let i = 0; i < 5; i++) P.record('candid', false, now);
  assert.strictEqual(P.weight(e, now), 10);           // capped
  P.reset();
  for (let i = 0; i < 3; i++) P.record('candid', true, now);
  assert.strictEqual(P.weight(e, now), 0.5);          // base 1 * first-try ease 0.5
  P.setTooEasy('candid', true);
  assert.ok(Math.abs(P.weight(e, now) - 0.2) < 1e-9);
  assert.ok(Math.abs(P.weight(e, now + 14 * 86400000) - 0.4) < 1e-9, 'staleness doubles after a week+');
  P.record('candid', false, now);
  assert.ok(!P.stats('candid').tooEasy, 'a miss clears too easy');
});

test('picker never repeats the previous word and avoids the last 5', () => {
  P.reset();
  const pool = WORDS.filter((w) => w.tier === 1);
  const recent = [];
  for (let i = 0; i < 3000; i++) {
    const e = P.pick(pool, recent);
    assert.ok(!recent.slice(-5).includes(e.word), `repeat of ${e.word}`);
    recent.push(e.word);
  }
  const tiny = pool.slice(0, 2), r2 = [];
  for (let i = 0; i < 200; i++) { const e = P.pick(tiny, r2); assert.notStrictEqual(e.word, r2[r2.length - 1]); r2.push(e.word); }
});

test('no word repeats within a run until the whole pool has been used', () => {
  P.reset();
  P.record('laconic', false); P.record('laconic', false); P.record('laconic', false); // heavy weight
  const pool = WORDS.filter((w) => w.tier === 1);
  const run = [];
  for (let i = 0; i < pool.length; i++) run.push(P.pick(pool, run).word);
  assert.strictEqual(new Set(run).size, pool.length);
});

test('missed words come up more often', () => {
  P.reset();
  const pool = WORDS.filter((w) => w.tier === 2 && w.importance === WORDS.find((x) => x.word === 'laconic').importance);
  for (const w of pool) P.record(w.word, true);
  P.record('laconic', false); P.record('laconic', false);
  let hits = 0;
  for (let i = 0; i < 5000; i++) if (P.pick(pool, []).word === 'laconic') hits++;
  const fair = 5000 / pool.length;
  assert.ok(hits > fair * 3, `laconic picked ${hits}, fair share ${fair.toFixed(0)}`);
});

test('progress survives a reload, and reset clears it', () => {
  P.reset();
  P.record('vapid', false);
  const saved = JSON.parse(store['steep.v1']);
  assert.strictEqual(saved.words.vapid.misses, 1);
  P.load();
  assert.strictEqual(P.stats('vapid').misses, 1);
  P.reset();
  P.load();
  assert.strictEqual(P.stats('vapid').misses, 0);
});

test('definition match: both directions, one right answer, main senses only', () => {
  const dirs = new Set();
  for (const e of WORDS) {
    const pool = WORDS.filter((w) => w.tier === e.tier);
    for (const dir of ['word', 'def']) {
      const q = Q.buildMatchQuestion(e, pool, WORDS, Math.random, dir);
      assert.strictEqual(q.kind, 'match');
      assert.strictEqual(q.choices.length, 4);
      assert.strictEqual(q.choices.filter((w) => w === e.word).length, 1);
      const i = q.choices.indexOf(e.word);
      if (dir === 'word') {
        assert.strictEqual(q.labels[i], e.definition, 'right label is the main definition');
        assert.strictEqual(new Set(q.labels).size, 4, `${e.word}: duplicate definitions offered`);
        const alts = (e.altSenses || []).map((a) => a.definition);
        assert.ok(!q.labels.some((l) => alts.includes(l)), 'never offers an alt sense');
      } else {
        assert.deepStrictEqual([...q.labels], [...q.choices]);
      }
    }
  }
  for (let i = 0; i < 50; i++) dirs.add(Q.buildMatchQuestion(WORDS[0], WORDS, WORDS).dir);
  assert.strictEqual(dirs.size, 2, 'alternates randomly between directions');
});

test('curveballs: alt meaning as the prompt, avoid words kept out, only once the main meaning is known', () => {
  const withAlt = WORDS.filter((e) => e.altSenses && e.altSenses.length);
  assert.ok(withAlt.length >= 20);
  for (const e of withAlt) {
    for (let k = 0; k < 10; k++) {
      const q = Q.buildMatchQuestion(e, WORDS, WORDS, Math.random, 'def', true);
      assert.ok(q.altSense && e.altSenses.includes(q.altSense), `${e.word}: uses an alt sense`);
      assert.strictEqual(q.prompt, q.altSense.definition);
      assert.strictEqual(q.choices.filter((w) => w === e.word).length, 1);
      const avoid = q.altSense.avoid || [];
      assert.ok(!q.choices.some((w) => avoid.includes(w)), `${e.word}: an avoid word was offered`);
    }
    assert.strictEqual(Q.buildMatchQuestion(e, WORDS, WORDS, Math.random, 'word', true).altSense, null, 'word -> meaning never curves');
  }
  const plain = WORDS.find((e) => !e.altSenses);
  assert.strictEqual(Q.buildMatchQuestion(plain, WORDS, WORDS, Math.random, 'def', true).altSense, null);
  const e = withAlt[0];
  P.reset();
  assert.strictEqual(Q.curveballFor(e, () => 0), false, 'not before the main meaning is known');
  P.record(e.word, true);
  assert.strictEqual(Q.curveballFor(e, () => 0), false, 'one right is not enough');
  P.record(e.word, true);
  assert.strictEqual(Q.curveballFor(e, () => 0), true, 'two in a row unlocks it');
  assert.strictEqual(Q.curveballFor(e, () => 0.9), false, 'only some of the time');
  Steep.prefs.set('curveballs', false);
  assert.strictEqual(Q.curveballFor(e, () => 0), false, 'off in Game options');
  Steep.prefs.set('curveballs', true);
  P.reset();
});

test('reset clears words, days and best Blast but not the grade choice', () => {
  store['steep.tiers'] = '[2,3]';
  P.record('vapid', false);
  P.setTooEasy('laconic', true);
  P.setBestBlast(40);
  P.reset();
  assert.strictEqual(Object.keys(P._state().words).length, 0);
  assert.strictEqual(Object.keys(P._state().days).length, 0);
  assert.strictEqual(P.bestBlast, 0);
  assert.strictEqual(P.dayStreak(), 0);
  assert.strictEqual(store['steep.tiers'], '[2,3]');
});

test('blast prompts: one right drop, main senses only, both prompt kinds', () => {
  const B = Steep.blast;
  const kinds = new Set();
  for (const e of WORDS) {
    const pool = WORDS.filter((w) => w.tier === e.tier);
    const p = B.buildPrompt(e, pool, WORDS);
    kinds.add(p.kind);
    assert.strictEqual(p.words.length, 4);
    assert.strictEqual(new Set(p.words).size, 4);
    assert.strictEqual(p.words.filter((w) => w === e.word).length, 1);
    if (p.kind === 'sentence') assert.ok(e.sentences.includes(p.sentence), 'never an alt-sense sentence');
    for (const w of p.words) if (w !== e.word) assert.ok(!Q.confusableWith(w, e.word));
  }
  assert.strictEqual(kinds.size, 2);
});

test('blast speed rises every 5 correct, capped; combo multiplies points', () => {
  const B = Steep.blast;
  assert.strictEqual(B.fallMs(0), B.fallMs(4));
  assert.ok(B.fallMs(5) < B.fallMs(4));
  assert.strictEqual(B.fallMs(500), B.fallMs(1000), 'capped');
  assert.ok(B.fallMs(1000) >= 4000);
  assert.deepStrictEqual([1, 4, 5, 9, 10, 30].map(B.points), [10, 10, 20, 20, 30, 30]);
});

test('word status: new, learning, trouble, familiar', () => {
  P.reset();
  assert.strictEqual(P.status('vapid'), 'new');
  P.record('vapid', true);
  assert.strictEqual(P.status('vapid'), 'learning');
  P.record('vapid', false); P.record('vapid', false);
  assert.strictEqual(P.status('vapid'), 'trouble');
  const day = 86400000, t0 = Date.now() - 5 * day;
  for (let i = 0; i < 5; i++) P.record('laconic', true, t0 + i * day);
  assert.strictEqual(P.status('laconic'), 'familiar');
});

test('word bank search: prefix first, then contains, then definition; filters by status', () => {
  P.reset();
  const B = Steep.bank;
  const r = B.search(WORDS, 'lac').map((e) => e.word);
  assert.strictEqual(r[0].startsWith('lac'), true);
  assert.ok(r.includes('laconic'));
  const firstNonPrefix = r.findIndex((w) => !w.startsWith('lac'));
  if (firstNonPrefix >= 0) assert.ok(r.slice(firstNonPrefix).every((w) => !w.startsWith('lac')));
  const laconic = WORDS.find((w) => w.word === 'laconic');
  assert.ok(B.search(WORDS, laconic.definition.split(' ').slice(-2).join(' ')).some((e) => e.word === 'laconic'), 'definition search');
  assert.strictEqual(B.search(WORDS, '').length, WORDS.length);
  assert.strictEqual(B.search(WORDS, 'zzzz').length, 0);
  P.record('vapid', false); P.record('vapid', false);
  assert.strictEqual(JSON.stringify(B.search(WORDS, '', 'trouble').map((e) => e.word)), '["vapid"]');
  assert.strictEqual(B.search(WORDS, '', 'new').length, WORDS.length - 1);
  assert.strictEqual(B.recordText('laconic'), 'Not practiced yet.');
  assert.ok(B.recordText('vapid').startsWith('Seen 2×, 0% right, 0 right in a row now. Last practiced today'));
});

test('game options: saved, validated, and change Blast speed, lives and prompts', () => {
  const Pr = Steep.prefs, B = Steep.blast;
  Pr.load();
  assert.strictEqual(Pr.get('blastSpeed'), 'normal');
  assert.strictEqual(Pr.set('blastSpeed', 'turbo'), false, 'rejects unknown values');
  Pr.set('blastSpeed', 'gentle'); Pr.set('blastLives', 5);
  const saved = JSON.parse(store['steep.prefs']);
  saved.blastLives = '5'; // a corrupted value falls back to the default
  store['steep.prefs'] = JSON.stringify(saved);
  Pr.load();
  assert.strictEqual(Pr.get('blastSpeed'), 'gentle');
  assert.strictEqual(Pr.get('blastLives'), 3);
  assert.ok(B.fallMs(0, { speed: 'gentle' }) > B.fallMs(0) && B.fallMs(0) > B.fallMs(0, { speed: 'fast' }));
  assert.strictEqual(B.fallMs(40, { speedUp: false }), B.fallMs(0), 'no speed-up keeps the starting speed');
  const e = WORDS[0];
  for (let i = 0; i < 20; i++) assert.strictEqual(B.buildPrompt(e, WORDS, WORDS, Math.random, 'sentence').kind, 'sentence');
  for (let i = 0; i < 20; i++) assert.strictEqual(B.buildPrompt(e, WORDS, WORDS, Math.random, 'definition').kind, 'definition');
  Pr.set('blastSpeed', 'normal'); Pr.set('blastLives', 3);
});

test('best Blast is kept per speed and lives', () => {
  P.reset();
  assert.strictEqual(P.setBestBlast(50), true);
  assert.strictEqual(P.setBestBlast(80, 'gentle-5'), true);
  assert.strictEqual(P.bestBlast, 50, 'an easier setup does not change the default best');
  assert.strictEqual(P.bestBlastFor('gentle-5'), 80);
  assert.strictEqual(P.setBestBlast(70, 'gentle-5'), false);
  P.reset();
  assert.strictEqual(P.bestBlastFor('gentle-5'), 0);
});

test('categories: built from data, progress counts, mastered when all familiar', () => {
  const C = Steep.cats;
  P.reset();
  assert.ok(ctx.CATEGORIES.length >= 5);
  for (const c of ctx.CATEGORIES) assert.ok(C.wordsIn(c.id).length >= 6, `${c.id} has 6+ words`);
  for (const w of WORDS) assert.ok(!w.categories || (w.categories.length >= 1 && w.categories.length <= 2));
  const id = ctx.CATEGORIES.reduce((a, b) => (C.wordsIn(a.id).length <= C.wordsIn(b.id).length ? a : b)).id;
  const words = C.wordsIn(id);
  let n = C.progressFor(id);
  assert.strictEqual(n.fresh, words.length);
  assert.strictEqual(n.mastered, false);
  P.record(words[0].word, false); P.record(words[0].word, false);
  n = C.progressFor(id);
  assert.strictEqual(n.practicing, 1); assert.strictEqual(n.trouble, 1);
  const day = 86400000, t0 = Date.now() - 6 * day;
  for (const w of words) for (let i = 0; i < 5; i++) P.record(w.word, true, t0 + i * day);
  n = C.progressFor(id);
  assert.strictEqual(n.familiar, words.length);
  assert.strictEqual(n.mastered, true);
  assert.strictEqual(C.masteredCount(), 1);
  P.reset();
});

test('storage failure falls back to memory', () => {
  P.reset();
  const real = ctx.localStorage.setItem;
  ctx.localStorage.setItem = () => { throw new Error('quota'); };
  P.record('vapid', true);
  assert.strictEqual(P.storageOk, false);
  assert.strictEqual(P.stats('vapid').correct, 1);
  ctx.localStorage.setItem = real;
});

console.log(`\n${passed} tests passed`);
