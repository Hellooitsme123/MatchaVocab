# SPEC: "Steep": a matcha-themed SAT vocab studier

> **For Claude Code:** Read this whole spec first. Before writing any code, reply with a short build plan (files, stages, open questions) and wait for my approval. Then build one stage at a time and test each stage in the browser before moving on.

---

## 1. What we're building

A single-page study app for hard SAT vocabulary. It quizzes me on difficult, varied words **in context** (sentence fill-ins), with a definition quiz and a fast arcade mode like Quizlet Blast. When I miss the same word **2 or more times**, the app offers to pause so I can study that word (definition, example sentences, synonyms, a memory hook) before continuing.

It looks like a calm, curated **"performative matcha" café**: deep forest green, blush pink, cream paper, leafy SVG decorations, elegant serif headings. Matcha puns are welcome but keep them light.

**Done means:** I open `index.html`, pick a difficulty tier and a mode, and study. Words I struggle with come up more often, the pause-to-learn card appears when I keep missing a word, and my progress is still there next time.

## 2. Tech stack

- Plain **HTML + CSS + vanilla JS**, with no framework, no build step and no external JS libraries
- Files:
  ```
  /index.html
  /css/styles.css       (design tokens as CSS variables at the top)
  /js/words.js          (the word bank: data only)
  /js/progress.js       (load/save progress, word-picking logic)
  /js/quiz.js           (Sentence Fill + Definition Match)
  /js/blast.js          (Blast mode game loop)
  /js/learn.js          (the "Steep on it" study card)
  /js/main.js           (screen switching, home, stats)
  /tools/               (build-time data pipeline only, never loaded by the app; see §3)
  /CREDITS.md           (data sources and licenses)
  ```
- Fonts come from Google Fonts, loaded with a single `<link>`
- Works offline once loaded, with no network calls (the app itself; the `/tools` scripts may download source data once at build time)

## 3. The word bank (`words.js`)

**450 words**, split unevenly into 3 tiers by word frequency: 170 Light Whisk / 155 Ceremonial / 125 Bitter Grade (the Digital SAT leans on moderately advanced academic words, so the easier tiers are larger). The words must be genuinely SAT-level or harder: no easy words like "happy" or "big", and no near-duplicates (don't include both "ameliorate" and "amelioration").

### 3a. Where the data comes from
The key data is **pulled from open word banks** by scripts in `/tools`; the rest is written by hand on top.

| Field | Source | How |
|---|---|---|
| Candidate words | Open SAT/TOEFL word lists (`chadananda/testwords`, ISC; `KyleBing/english-vocabulary` SAT + TOEFL lists, BSD-3-Clause) | Merged and de-duplicated; near-duplicate roots dropped |
| `importance` | Same lists | How many of the source lists include the word (more lists = more likely to be tested) |
| `rarity` / tier | Word-frequency data (`wordfreq` Zipf score) | Rarer = harder. Tiers are cut from the frequency bands, then hand-adjusted |
| `pos`, `definition`, `synonyms`, `antonyms` | Princeton **WordNet 3.1** (permissive license) | The SAT-relevant sense is picked; the definition is rewritten if it fails §3c |
| `sentences`, `hook`, `check` | **Written originally** | Not copied from any dictionary or prep book |

Pipeline: `tools/pull.py` merges the downloaded sources into `tools/raw-words.json` → `tools/shortlist.json` (hand-picked, with per-word WordNet sense choices) → `tools/shortlist.py` writes `tools/shortlist.md` for review (~160 words) → hand-written fields are added → `tools/build.js` writes `js/words.js` → `tools/check-words.js` validates it. All sources and their licenses are listed in `CREDITS.md`.

### 3b. Tiers

| Tier | Label in UI | Count | Examples |
|---|---|---|---|
| 1 | **Light Whisk** (hard) | ~50 | *ambivalent, pragmatic, scrutinize, mitigate, candid* |
| 2 | **Ceremonial** (harder) | ~50 | *equivocal, obsequious, laconic, ephemeral, intransigent* |
| 3 | **Bitter Grade** (brutal) | ~50 | *pusillanimous, sycophantic, perfunctory, recalcitrant, obfuscate* |

Mix the parts of speech (nouns, verbs, adjectives) and topics (science, history, social, emotional) so the sets don't feel samey.

**Format of each entry:**
```js
{
  word: "laconic",
  pos: "adjective",
  tier: 2,
  definition: "using very few words; brief to the point of seeming rude or mysterious",
  sentences: [
    "Known for her *laconic* replies, the coach answered the reporter's long question with a single nod.",
    "His *laconic* text — 'k.' — told me he was still annoyed.",
    "The *laconic* note on the fridge simply read: 'Gone. Back Tues.'"
  ],
  synonyms: ["terse", "curt", "succinct"],
  antonyms: ["verbose", "garrulous"],
  hook: "LACONIC → 'lack-a-talk': someone who lacks talk.",
  check: {
    right: "Her *laconic* answer, 'Fine,' ended the conversation.",
    wrong: "He gave a *laconic* three-hour speech about his summer."
  },
  importance: 3,   // number of source lists that include it (pulled)
  rarity: 2.4      // Zipf frequency (pulled); lower = rarer
}
```
- Every entry has **exactly 3 sentences**. The target word is wrapped in `*asterisks*` so the app can blank it out or highlight it.
- Sentences use the word in its **base form** wherever it reads naturally ("tried to *mitigate*", "a *laconic* reply"). No `forms` data is needed. If a sentence really needs an inflected form, it's allowed and the choices show "(any form)". An optional `forms` field can be added later if needed.
- The sentences must use context clues, so a careful reader could work out the word, like real SAT questions. Make them vivid, and some can be modern or funny.
- Every entry has a short, memorable `hook`, plus a `check` pair for the quick check (§5).
- **Multiple meanings:** each entry's main `definition`, `sentences` and `check` cover ONE meaning: the one the SAT usually tests. Words with a second meaning that SAT passages really use (e.g. *candid* photo, *belligerent* nations, *self-effacing*) get an optional `altSenses: [{ definition, sentence, pos?, avoid? }]` (1–2 items; only meanings in use today). `avoid` lists bank words whose own meaning also fits the alt definition, so a curveball never has two right answers. Slang and narrow technical meanings are left out.
- **Older meanings:** a word whose meaning has shifted over time (e.g. *egregious* once meant distinguished) can get a `onceMeant` note from `tools/once-meant.json`. It is shown on the study card only and never quizzed: the SAT tests today's meanings.
- Sentences, hooks and checks are written originally. Don't copy them from dictionaries or prep books.

### 3c. Definitions must not give the word away
The definition is the prompt in Blast and Definition Match, so it must not reveal the answer:
- It must not contain the word itself, any form of it, or any word sharing its root (e.g. "obfuscate" can't be defined using "obfuscation"; "candid" can't use "candor").
- It must not contain another word from the bank (so a definition never echoes one of the other choices).
- It must not be a bare one-word synonym ("brief"). It should be a short phrase of 4–20 words.
- `tools/check-words.js` flags violations automatically (same-stem matching on the first 5 letters, after removing common suffixes). Flagged pulled definitions are rewritten by hand.

## 4. Modes

### 4a. Sentence Fill (the main mode)
- Shows one sentence with the word blanked out (`______`), plus **4 answer choices**.
- Wrong choices come from the same tier, **and the same part of speech where possible**, so I can't guess from grammar alone.
- Choices always show the **base form** of each word. Because sentences are written in base form (§3), the blank and the choices normally match. When a sentence uses an inflected form, show a small "(any form)" note under the blank.
- After I answer: correct turns the choice green with a little whisk animation, wrong turns it red and shows the right answer. Then I press **Next** (or Enter).
- The feedback has a collapsed **"What do the other choices mean?"** list: every choice with its part of speech and definition, my wrong pick marked ✗ and the answer ✓. (Also in Definition Match.)
- Each time a word comes up, use a different one of its 3 sentences, cycling through them.
- If the word has `altSenses`, roughly 1 in 4 of its appearances uses an alt sentence instead, labeled "another meaning" so I know it's not the main sense. Blast never uses alt senses. Definition Match uses them only as curveballs (§4b).

### 4b. Definition Match
- Shows the word, its part of speech and **4 definitions** to choose from (or the reverse: a definition with 4 words; alternate randomly).
- Same feedback, Next button and miss tracking as Sentence Fill.
- **Curveballs:** in the definition → word direction, about 1 in 5 questions for a word with `altSenses` shows its second meaning instead, but only once the main meaning has been right at least 2 times in a row. The question is labelled "Curveball", wrong choices skip that meaning's `avoid` words, and the feedback shows the usual meaning too. Can be turned off in Game options.

### 4c. Blast (arcade mode, like Quizlet Blast)
- At the top of the screen sits a **prompt**: a definition *or* a blanked sentence (randomly mixed).
- **4 matcha drops** (round green bubbles with a leaf highlight), each labeled with a word, float slowly down the play area. One is correct.
- Click or tap the right drop: it bursts into a little splash, the score goes up, the combo goes up, and a new prompt and drops spawn.
- Click a wrong drop **or** let the correct drop reach the bottom: lose one of **3 lives** (shown as 3 small matcha cups that empty out), and mark that word missed.
- Speed rises slightly every 5 correct answers, up to a cap.
- **Combo meter**: a matcha latte glass that fills as the combo grows. At 5, 10 and 15 in a row, show a short message ("Whisked to perfection 🍵").
- A run ends when all lives are gone. The results show the score, best combo, accuracy and the words I missed.
- Keyboard play: keys 1–4 select drops (labeled left to right), Space pauses.
- Use `requestAnimationFrame` for movement. Pause automatically when the tab is hidden.

### 4d. Trouble Words review
- Lists every word with 2+ misses, sorted by most misses. Each has a "Steep on it" button that opens the study card.
- "Practice these" starts a Sentence Fill round using only trouble words.


### 4e. Word Bank
- A search box (matches the word first, then words containing it, then definitions and synonyms) and status filters: All, New, Learning, Trouble, Familiar, Too easy.
- Each row shows the word, part of speech, grade, status, definition and my record ("Seen 4×, 75% right, 2 right in a row now. Last practiced yesterday."). Choosing a row (or Enter in the search box for the top match) opens its study card.
- The study card also shows the status and record line, wherever it's opened.

### 4f. Categories
- Topic categories from `tools/categories.json` (merged by `tools/build.js`): uneven sizes, a word has 0-2 categories, and not every word has one. A category with fewer than 6 words is left out.
- The Categories screen shows each category with a layered progress bar (familiar / practicing / new). A category is **mastered** when every word in it is Familiar; Home shows "N of M mastered".
- A category page lists its words (trouble and learning first) and starts Sentence Fill, Definition Match or Blast with only that category's words.
- **The topic is never shown during a question** (it would hint at the answer): the round is labelled with the mode only, and wrong choices still come from the whole bank. Only the results title names the category.
## 5. Miss tracking & the "Steep on it" study card (the key feature)

**Trigger:** when a word's total misses reach **2 or more**, the feedback after a wrong answer shows a highlighted button: **🍵 Steep on it: learn "laconic"**. It's optional, and I can skip it with Next.
- In Blast, the game **pauses automatically** when I miss a word that's at 2+ misses, and shows a small panel: "You've missed *laconic* 2×. Steep on it?" with **[Learn it]** and **[Keep blasting]**. The timer and drops freeze while the panel is open.

**The study card** (a modal on a blush card with a forest header) shows:
1. The word, its part of speech and the miss count ("missed 3×")
2. The definition in large readable text
3. All 3 example sentences, with the word **highlighted** (not blanked)
4. Synonyms and antonyms as small pills
5. The memory hook in an italic serif callout
5b. **Also means…** (only if the word has `altSenses`): each alt definition with its sentence, word highlighted. A **Once meant…** line under the hook if the word has `onceMeant`.
6. **Quick check**: 2 short sentences. I pick the one that uses the word *correctly*. The wrong one should misuse it in a believable way, generated by putting a synonym's context next to an obviously wrong one, or written by hand in the data if simpler. If generating these is unreliable, skip the quick check and note it in the plan.
7. A **[Got it, back to practice]** button that returns to exactly where I was, resuming Blast if I was playing it.

Opening the study card is just for learning; it doesn't change any status. A word leaves the Trouble Words list once I get it right **3 times in a row** (its miss history stays in stats).

## 6. Word picking & progress (`progress.js`)

**Saved per word**, in `localStorage` under one key (wrap reads and writes in try/catch, and keep working in memory if storage fails):
```js
{ seen, correct, misses, streak, lastSeen, history, familiar, tooEasy }   // history = last 5 results with dates
```
- **Familiar** = the last **5 attempts are all correct (100%)** and they're spread over **at least 2 different days**, so it's confirmed over time and not just in one sitting. A single miss removes the Familiar status until the rule is met again.

**Picking the next word** (weighted random within the chosen tier or tiers):

`weight = base × importanceBoost × easeFactor × staleness`

1. **Base** (my history with the word):
   - Unseen words: 3
   - Words with misses: 3 + misses × 2 (capped at 10)
   - Familiar words: 0.5
   - Everything else: 1
2. **Importance boost** (from the pulled data): words that appear on more source lists are more likely to be tested, so they come up more. `importanceBoost` = 1.0 for 1 list, 1.25 for 2, 1.5 for 3 or more.
3. **Ease factor** (personalization): words that are easy *for me* come up less.
   - **First-try streak:** a word I've answered correctly on its first 3 appearances, with no misses ever, gets 0.5.
   - **"Too easy" button:** shown in the feedback after a correct answer. It marks the word `tooEasy` and sets the factor to 0.2. It can be undone from the study card or Settings.
   - A miss always resets the ease factor to 1 and clears `tooEasy`.
   - Everything else: 1.
4. **Staleness** (words I haven't practiced come back): multiply by `1 + min(daysSinceLastSeen / 7, 1)`, so a word untouched for a week or more has up to ×2 weight. This also brings Familiar words back for occasional review.
- **No word repeats within one practice run** (a 15-question round or a Blast run) until every word in the pool has been used; after that, never the same word twice in a row and avoid the last 5. A round is 15 questions, or fewer if the pool is smaller.
- The Trouble Words list ignores importance and ease: it's purely miss-based.

There's also a "Reset progress" button in settings, with a confirm step.

**Game options** (Settings, saved separately from progress; Reset progress keeps them): questions per round (10/15/20/30), Definition Match direction (mixed / word → meaning / meaning → word), Blast speed (gentle ×1.4 fall time / normal / fast ×0.7), Blast lives (1/3/5), Blast speed-up on or off, Blast prompts (mixed / definitions / sentences), curveballs on or off. Best Blast scores are kept per speed + lives, and Home shows the best for the current setup.

## 7. Screens & flow

1. **Home ("The Tea Bar")**:
   - Logo "Steep." plus the tagline "SAT vocab, whisked daily."
   - Tier picker as 3 pill toggles (multiple allowed): Light Whisk / Ceremonial / Bitter Grade
   - Mode cards (blush cards with icons): **Sentence Fill**, **Definition Match**, **Blast**, **Trouble Words** (with a badge count)
   - Stats strip: words familiar / total, today's accuracy, best Blast score, day streak
2. **Quiz screen** (Sentence Fill / Definition Match): a progress bar shaped like a bamboo whisk handle, a question counter, the question, 4 choices and a footer with Next. Rounds are 15 questions, then a results screen.
3. **Blast screen**: the prompt bar at top, the play area on a cream background with faint leaf decorations, lives and score at top right, the combo glass on the side, and a pause button.
4. **Results screen**: score, accuracy, a list of missed words (each with "Steep on it"), and **[Again]** / **[Home]** buttons.
5. **Study card**: a modal over any screen (see §5).

## 8. Design tokens

### Colors
| Token | Hex | Use |
|---|---|---|
| `--forest` | `#1F4D3F` | Headers, primary buttons, study-card header, Blast prompt bar |
| `--forest-dark` | `#163A2F` | Button hover, footer |
| `--matcha` | `#8DB255` | Correct answers, drops, accents, focus rings |
| `--matcha-mist` | `#EEF5E4` | Soft section backgrounds |
| `--blush` | `#F9D3DC` | Mode cards, study card body, pills |
| `--blush-deep` | `#F2B8C6` | Badges, hover |
| `--wrong` | `#C8505E` | Wrong answers (a dusty berry red) |
| `--cream` | `#FBF8F2` | Page background |
| `--ink` | `#1E2A24` | Body text |
| `--ink-soft` | `#5B6660` | Secondary text |

### Typography
| Role | Font |
|---|---|
| Headings & the word being studied | **Cormorant Garamond** 600 |
| Script accents ("Steep on it") | Cormorant Garamond italic |
| Big display outline text ("STEEP.", "BLAST") | **Bebas Neue** with `-webkit-text-stroke`, transparent fill |
| Body, sentences, choices | **Poppins** 400/500, 16–18px, line-height 1.6 |

### Look & feel
- Card radius 12px, button radius 4px, pills 999px, with very soft shadows
- Leaf SVGs in `--matcha`, partly cropped off the screen edges at 60–80% opacity
- A slowly rotating circular text badge on Home ("whisk your way to a 1600 •"), off under `prefers-reduced-motion`
- Draw all icons, drops, cups and the whisk as **inline SVG**, with no image files and no real brand logos
- Small touches: a steam swirl over the results-screen cup, a gentle whisk wiggle on correct answers

## 9. Responsive & accessibility

- It must feel good on a **phone** (I'll study on mine): choices are big tap targets (min 48px), and Blast drops are big enough to tap
- Breakpoints: ≤640px, ≤1024px, >1024px. No horizontal scroll.
- Full keyboard support: 1–4 to answer, Enter for Next, Esc closes the study card, Space pauses Blast
- `prefers-reduced-motion`: Blast drops move in steps or more slowly, and the other animations turn off
- Color isn't the only signal: add ✓ / ✗ icons to correct and wrong states
- Text contrast meets WCAG AA, with visible focus rings in `--matcha`

## 10. Build stages

0. **Data pipeline.** Pull the sources, build the shortlist for my review, add the hand-written fields, generate `words.js`. *Test:* `node tools/check-words.js` passes, including the §3c giveaway checks.
1. **Word bank + Sentence Fill + miss tracking + study card.** This is the riskiest part, so it goes first. *Test:* blanks render correctly for inflected forms, wrong answers share the part of speech, and the "Steep on it" button appears exactly when a word hits 2 misses.
2. **Definition Match + progress saving + Home screen + stats.** *Test:* reload the page and progress is still there; reset works.
3. **Blast mode.** *Test:* hits and misses register correctly, lives and combo work, the game freezes when the study panel opens and resumes after, and it's playable by touch and keyboard.
4. **Trouble Words, Results screen, matcha polish, accessibility pass.** *Test:* the checklist in §11.

## 11. Acceptance checklist

- [x] 150+ words across 3 tiers, pulled from open word banks (credited in `CREDITS.md`), each with 3 original context-clue sentences, synonyms, antonyms, a hook and a quick check
- [x] No definition gives its word away (`tools/check-words.js` passes)
- [x] Words with `altSenses` show "Also means…" in the study card, occasionally in Sentence Fill, and as Definition Match curveballs; never in Blast
- [x] Words with `onceMeant` show "Once meant…" on the study card only
- [x] Important words come up more often; "Too easy" and first-try-streak words come up less
- [x] Sentence Fill, Definition Match and Blast all work and track misses
- [x] The "Steep on it" study card appears after a word's 2nd miss, and pauses Blast
- [x] A word leaves Trouble Words after 3 correct answers in a row
- [x] A word becomes Familiar after 5 correct in a row across 2+ days; unpracticed words come back more often
- [x] Missed words come up more often, and the same word never appears twice in a row
- [x] Progress survives a page reload, and reset works
- [x] Works well at 375px (phone) and 1440px (desktop)
- [x] Full keyboard play, reduced-motion respected, no console errors
- [x] The matcha look is consistent: only the §8 colors, inline SVGs, no real brand names or logos

## 12. Defaults chosen (change any before building)

- Study card trigger: **2 misses**, offered as a button (auto-pause only in Blast)
- Blast style: **falling matcha drops, 3 lives, combo meter**
- Word bank: **3 tiers** you can mix, pulled from open sources plus hand-written sentences, hooks and checks
- Choices: **base form only** (no inflected-form data)
- Personalization: importance boost ×1.0–1.5; ease factor 0.5 (first-try streak) or 0.2 ("Too easy")
- Round length: **15 questions**
