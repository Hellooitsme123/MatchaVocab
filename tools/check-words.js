#!/usr/bin/env node
// Validates authored word entries (tools/authored/batch-*.json) or the final bank (js/words.js).
//   node tools/check-words.js tools/authored/batch-1.json   # one batch
//   node tools/check-words.js                               # js/words.js (full checks)
// Exit code 1 if any ERROR. WARNs are for review.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const TOOLS = __dirname;
const ROOT = path.dirname(TOOLS);

// Must match tools/shortlist.py root(): strip one common suffix, keep first 5 letters.
const SUFFIXES = ['ousness', 'iveness', 'ation', 'ition', 'ment', 'ness', 'ance', 'ence', 'ious',
  'ous', 'ive', 'ity', 'ate', 'ize', 'ise', 'ing', 'ion', 'al', 'ic', 'ly', 'ed', 'y', 'e'];
function root(w) {
  w = w.toLowerCase();
  for (const s of SUFFIXES) {
    if (w.endsWith(s) && w.length - s.length >= 4) { w = w.slice(0, -s.length); break; }
  }
  return w.slice(0, 5);
}
const tokens = (s) => (s.toLowerCase().match(/[a-z]+/g) || []);
const norm = (s) => s.toLowerCase().replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim();

function loadBank() {
  const sl = JSON.parse(fs.readFileSync(path.join(TOOLS, 'shortlist.json'), 'utf8'));
  return new Set(['1', '2', '3'].flatMap((t) => sl[t]));
}

function loadEntries(file) {
  if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'));
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), ctx);
  return ctx.window.WORDS;
}

function check(entries, { full }) {
  const errors = [], warns = [];
  const E = (w, m) => errors.push(`${w}: ${m}`);
  const W = (w, m) => warns.push(`${w}: ${m}`);
  const bank = loadBank();
  const seenWords = new Map(), seenDefs = new Map();

  for (const e of entries) {
    const w = e && e.word;
    if (typeof w !== 'string' || !/^[a-z]+$/.test(w)) { E(String(w), 'missing/invalid "word"'); continue; }
    if (seenWords.has(w)) E(w, 'duplicate word');
    seenWords.set(w, e);
    if (!bank.has(w)) E(w, 'not in tools/shortlist.json');
    if (!['adjective', 'verb', 'noun'].includes(e.pos)) E(w, `pos must be adjective/verb/noun, got ${e.pos}`);
    if (full && ![1, 2, 3].includes(e.tier)) E(w, 'tier must be 1, 2 or 3');

    // definition
    const checkDef = (d, label) => {
      if (typeof d !== 'string' || !d.trim()) { E(w, `missing ${label}`); return; }
      const t = tokens(d);
      if (t.length < 4 || t.length > 20) E(w, `${label} has ${t.length} words (need 4-20)`);
      const giveaway = t.filter((x) => x.length >= 4 && root(x) === root(w));
      if (giveaway.length) E(w, `${label} gives the word away (shares root): ${giveaway.join(', ')}`);
      const echoes = [...new Set(t.filter((x) => x !== w && bank.has(x)))];
      if (echoes.length) E(w, `${label} contains other bank word(s): ${echoes.join(', ')}`);
      if (/;| or /.test(d)) W(w, `${label} has ";" or "or": make sure it is ONE sense`);
      const k = norm(d);
      if (seenDefs.has(k)) E(w, `${label} is the same as a definition of "${seenDefs.get(k)}"`);
      seenDefs.set(k, w);
    };
    checkDef(e.definition, 'definition');

    // synonyms / antonyms
    for (const [field, min, max] of [['synonyms', 2, 4], ['antonyms', 1, 3]]) {
      const v = e[field];
      if (!Array.isArray(v)) { E(w, `${field} must be an array`); continue; }
      if (v.length < min || v.length > max) (field === 'antonyms' && v.length === 0 ? W : E)(w, `${field}: ${v.length} items (want ${min}-${max})`);
      for (const s of v) {
        if (typeof s !== 'string' || !s.trim()) E(w, `${field} has an empty item`);
        else if (root(s) === root(w)) E(w, `${field} item "${s}" shares the word's root`);
      }
    }

    // sentences
    const marker = /\*([^*]+)\*/g;
    const checkMarked = (s, label) => {
      if (typeof s !== 'string') { E(w, `${label} is not a string`); return; }
      const m = [...s.matchAll(marker)];
      if (m.length !== 1) { E(w, `${label} needs exactly one *word* marker (found ${m.length})`); return; }
      const form = m[0][1].toLowerCase();
      if (form !== w) {
        if (root(form) !== root(w) && !form.startsWith(w.slice(0, 4))) E(w, `${label} marks "${form}", not a form of ${w}`);
        else W(w, `${label} uses inflected form "${form}" → shown as "(any form)"`);
      }
      const n = tokens(s).length;
      if (n < 8 || n > 40) E(w, `${label} has ${n} words (want 8-40)`);
      const rest = s.replace(marker, ' ').toLowerCase();
      for (const syn of e.synonyms || []) {
        if (typeof syn === 'string' && new RegExp(`\\b${syn.toLowerCase()}\\b`).test(rest)) W(w, `${label} contains synonym "${syn}" (makes the blank too easy?)`);
      }
      return rest;
    };
    if (!Array.isArray(e.sentences) || e.sentences.length !== 3) E(w, 'needs exactly 3 sentences');
    else {
      e.sentences.forEach((s, i) => checkMarked(s, `sentence ${i + 1}`));
      if (new Set(e.sentences.map(norm)).size !== 3) E(w, 'sentences are not all different');
    }

    // hook + check
    if (typeof e.hook !== 'string' || !e.hook.trim()) E(w, 'missing hook');
    else if (tokens(e.hook).length > 30) E(w, `hook is ${tokens(e.hook).length} words (max 30)`);
    if (!e.check || typeof e.check !== 'object') E(w, 'missing check {right, wrong}');
    else {
      checkMarked(e.check.right, 'check.right');
      checkMarked(e.check.wrong, 'check.wrong');
      if (e.check.right && e.check.right === e.check.wrong) E(w, 'check.right and check.wrong are identical');
      if ((e.sentences || []).includes(e.check.right)) E(w, 'check.right must not reuse an example sentence');
    }

    // optional older meaning: study card only, never quizzed
    if (e.onceMeant !== undefined) {
      const n = typeof e.onceMeant === 'string' ? e.onceMeant.trim().split(/\s+/).length : 0;
      if (n < 6 || n > 40) E(w, `onceMeant must be a 6-40 word sentence (has ${n})`);
      if (typeof e.onceMeant === 'string' && e.onceMeant.includes('*')) E(w, 'onceMeant must not use *asterisks*');
    }

    // optional second meanings: [{ definition, sentence, pos? }]
    if (e.altSenses !== undefined) {
      if (!Array.isArray(e.altSenses) || e.altSenses.length < 1 || e.altSenses.length > 2) E(w, 'altSenses must be an array of 1-2 items');
      else e.altSenses.forEach((a, i) => {
        const label = `altSenses[${i}]`;
        if (!a || typeof a !== 'object') { E(w, `${label} must be an object`); return; }
        const extra = Object.keys(a).filter((k) => !['definition', 'sentence', 'pos', 'avoid'].includes(k));
        if (extra.length) E(w, `${label} has unknown field(s): ${extra.join(', ')}`);
        if (a.pos !== undefined && !['adjective', 'verb', 'noun'].includes(a.pos)) E(w, `${label}.pos must be adjective/verb/noun`);
        checkDef(a.definition, `${label}.definition`);
        // avoid: bank words whose own meaning fits this alt definition (kept out of curveball wrong choices)
        if (a.avoid !== undefined) {
          if (!Array.isArray(a.avoid) || a.avoid.some((x) => typeof x !== 'string')) E(w, `${label}.avoid must be an array of words`);
          else if (full) a.avoid.filter((x) => x === w || !entries.some((o) => o.word === x)).forEach((x) => E(w, `${label}.avoid: "${x}" is not another bank word`));
        }
        checkMarked(a.sentence, `${label}.sentence`);
        if ([...(e.sentences || []), e.check && e.check.right, e.check && e.check.wrong].includes(a.sentence)) E(w, `${label}.sentence reuses another sentence`);
      });
    }
  }

  if (full) {
    for (const t of [1, 2, 3]) {
      const inTier = entries.filter((e) => e.tier === t);
      if (inTier.length < 50) E(`tier ${t}`, `only ${inTier.length} words (need 50+)`);
      for (const e of inTier) {
        const peers = inTier.filter((x) => x.pos === e.pos && x.word !== e.word).length;
        if (peers < 3) E(e.word, `only ${peers} same-tier ${e.pos}s for wrong choices (need 3)`);
      }
    }
    const roots = new Map();
    for (const e of entries) {
      const k = root(e.word);
      if (roots.has(k)) E(e.word, `same root as ${roots.get(k)}`);
      roots.set(k, e.word);
    }
  }
  return { errors, warns };
}

if (require.main === module) {
  const file = process.argv[2] ? path.resolve(process.argv[2]) : path.join(ROOT, 'js/words.js');
  const full = !process.argv[2] || process.argv.includes('--full');
  let entries;
  try { entries = loadEntries(file); } catch (err) { console.error(`ERROR: cannot read ${file}: ${err.message}`); process.exit(1); }
  if (!Array.isArray(entries)) { console.error('ERROR: expected an array of entries'); process.exit(1); }
  const { errors, warns } = check(entries, { full });
  for (const m of warns) console.log(`WARN  ${m}`);
  for (const m of errors) console.log(`ERROR ${m}`);
  console.log(`\n${entries.length} entries checked: ${errors.length} errors, ${warns.length} warnings`);
  process.exit(errors.length ? 1 : 0);
}
module.exports = { check, root };
