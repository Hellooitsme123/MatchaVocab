# Authoring brief: Steep word bank

You are writing study content for "Steep", an SAT vocabulary app for a high-school student studying for the SAT. Quality matters more than speed: a student will trust these sentences and definitions.

## Your job
Read `tools/authored/input-N.json` (your batch: 27 words with data pulled from WordNet). Write `tools/authored/batch-N.json`: a JSON array with one object per input word, **in the same order**, in exactly this shape:

```json
{
  "word": "laconic",
  "pos": "adjective",
  "definition": "using very few words, to the point of seeming curt or mysterious",
  "definitionEdited": true,
  "synonyms": ["terse", "curt", "succinct"],
  "antonyms": ["verbose", "garrulous"],
  "sentences": [
    "Known for her *laconic* replies, the coach answered the reporter's rambling two-minute question with a single nod.",
    "After our fight, his *laconic* text ('k.') told me he was still annoyed.",
    "The *laconic* note on the fridge said only: 'Gone. Back Tues.'"
  ],
  "hook": "LACONIC → 'lack-a-talk': someone who lacks talk.",
  "check": {
    "right": "Her *laconic* answer, a flat 'Fine,' ended the conversation.",
    "wrong": "He gave a *laconic* three-hour speech about his summer vacation."
  }
}
```

Use plain JSON: double quotes, no comments, no trailing commas. Use straight apostrophes inside sentences (they're fine inside JSON double-quoted strings).

## Rules

### word, pos
Copy `word` from the input. Keep `pos` unless it's clearly wrong for the word's main SAT meaning (then fix it and mention that in your report).

### definition (critical: it is the prompt in a speed game)
- ONE clear sense: the meaning the SAT tests. 4–20 words. Plain, student-friendly English.
- Keep the pulled WordNet definition if it is already accurate, single-sense, clear and passes the checks below; set `"definitionEdited": false`. Otherwise rewrite it in your own words and set `"definitionEdited": true`. Inputs with `flags` almost always need a rewrite.
- It must NOT give the word away: no form of the word, nothing sharing its root (no "candor" for *candid*, no "scruples" for *scrupulous*, no "superior" for *supercilious*).
- It must NOT contain any other word from the bank (`tools/shortlist.json`, all three tiers): the checker enforces this.
- It must be distinguishable from near-synonyms in the bank, so a student can tell which one fits. E.g. *mitigate* vs *palliate*, *berate* vs *chide*, *elicit* vs *evoke*, *adamant* vs *intransigent*, *assuage* vs *placate*: write each so the difference shows (*chide* = mild scolding; *berate* = long, angry scolding).
- Not just a one-word synonym.

### synonyms (2–4), antonyms (1–3)
- Start from the pulled lists, but drop weak, rare, archaic or wrong-sense ones ("forked" for *equivocal*, "crisp" for *laconic*) and add better common ones. Single words a student would know or should know.
- Nothing sharing the word's root (no "unequivocal" as an antonym of *equivocal*).

### sentences (exactly 3)
- The target word appears exactly once, wrapped in `*asterisks*`, **in its base form** (exactly the `word` string). Rephrase rather than inflect: "tried to *mitigate*", "a *laconic* reply", "an act of *temerity*". Avoid "-ed/-s/-ing/-ly" forms. Inflect only if there's truly no natural base-form sentence (rare: at most one sentence per word).
- **Context clues are the point.** With the word blanked, a careful reader must be able to work out the meaning from the sentence alone: a contrast ("Unlike her chatty sister, …"), a cause/effect, a restatement after a colon or dash, or a vivid example. A sentence where several bank words would fit equally well is a bad sentence.
- Don't put the word's own listed synonyms in its sentences: that makes the blank trivial.
- 8–40 words each. Three different settings (e.g. school or friends, history or science, work or sports or online life). Vivid, specific, some modern or funny. Never mean-spirited, never about real living people, no brand names.
- All original. Don't reproduce sentences from dictionaries, WordNet examples or prep books.

### hook
A short, memorable memory trick, ≤ 30 words: a sound-alike, a word picture or a root breakdown (only real etymology if you're sure; otherwise a clearly-silly sound-alike). Format like `WORD → ...`.

### check (the "quick check" in the study card)
- `right`: a NEW sentence (not one of the 3 above) that uses the word correctly, with the word in `*asterisks*`.
- `wrong`: a sentence that misuses the word **in a believable way**, the kind of mistake a student who half-knows the word would make: confusing it with a sound-alike or a related meaning (e.g. *laconic* used as "lazy", *fortuitous* used as "fortunate wealth", *enervate* used as "energize"). Grammatically fine; only the meaning is wrong. Not absurd.
- Both 8–40 words, base form in `*asterisks*`.

### altSenses (optional: only for words told to have one)
A second real meaning that SAT passages use, e.g. *candid* = "informal and unposed" (a candid photo).
```json
"altSenses": [
  { "definition": "informal and natural, not posed or rehearsed", "sentence": "The yearbook's best shot was a *candid* one of the team laughing in the rain, not the stiff official portrait." }
]
```
- `definition`: same rules as the main definition (4–20 words, one sense, no giveaway, no bank words), and clearly different from the main meaning.
- `sentence`: one sentence (8–40 words) whose context clues point to THIS meaning, not the main one. Word in `*asterisks*`; an inflected form is OK here if needed.
- Add `"pos"` only if the alt meaning is a different part of speech.
- The main `definition`, `sentences` and `check` must all be about the MAIN meaning only. If a main sentence actually uses the alt meaning, replace it with a new main-meaning sentence.
- These are shown in the study card ("Also means…") and occasionally in Sentence Fill, never in Blast or Definition Match.

## Check your work
Run `node tools/check-words.js tools/authored/batch-N.json` and fix every ERROR. Read every WARN: fix it unless you have a good reason (inflected forms and definitions with "or" should be rare). Re-run until there are 0 errors.

Then re-read your batch once as a picky SAT tutor: is each definition accurate for the SAT sense? Does each sentence's clue actually point to this word over its near-synonyms? Is each `wrong` check a believable mistake? Fix anything weak.

## Don't
- Don't edit any file other than your `batch-N.json`.
- Don't run git commands.

## Report back (short)
- Checker result (errors/warnings)
- Words whose `pos` you changed, and why
- Any word you're unsure about (meaning, or hard to write good clues for)
