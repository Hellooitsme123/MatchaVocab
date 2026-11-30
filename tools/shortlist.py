#!/usr/bin/env python3
"""Stage 0, step 2: turn tools/shortlist.json into tools/shortlist-data.json + tools/shortlist.md for review.

Run:  tools/.venv/bin/python -I tools/shortlist.py
Words not in raw-words.json (outside the frequency band) are looked up in WordNet directly.
"""
import json, re, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import pull  # noqa: E402
from wordfreq import zipf_frequency  # noqa: E402

TOOLS = pull.TOOLS
TIER_NAMES = {"1": "Light Whisk", "2": "Ceremonial", "3": "Bitter Grade"}


def root(w):
    """Same-root key: first 5 letters after stripping common suffixes (shared with check-words.js)."""
    w = w.lower()
    for s in pull.SUFFIXES:
        if w.endswith(s) and len(w) - len(s) >= 4:
            w = w[: -len(s)]
            break
    return w[:5]


def flags_for(e, bank_words):
    out = []
    d = e["definition"].lower()
    tokens = re.findall(r"[a-z]+", d)
    if any(root(t) == root(e["word"]) for t in tokens if len(t) >= 4):
        out.append("definition shares the word's root")
    echoes = sorted({t for t in tokens if t in bank_words and t != e["word"]})
    if echoes:
        out.append("definition contains bank word(s): " + ", ".join(echoes))
    n = len(tokens)
    if n < 4 or n > 20:
        out.append(f"definition is {n} words (want 4-20)")
    if ";" in d or " or " in f" {d} ":
        out.append("multi-sense definition: tighten")
    if not e["synonyms"]:
        out.append("no synonyms")
    if not e["antonyms"]:
        out.append("no antonyms")
    return out


def main():
    raw = {r["word"]: r for r in json.loads((TOOLS / "raw-words.json").read_text())}
    picks = json.loads((TOOLS / "shortlist.json").read_text())
    sense = picks.get("_sense", {})
    idx = {p: pull.load_index(p) for p in pull.POS_FILES}
    data = {p: pull.Data(p) for p in pull.POS_FILES}

    all_words = [w for t in TIER_NAMES for w in picks[t]]
    dupes = sorted({w for w in all_words if all_words.count(w) > 1})
    roots = {}
    for w in all_words:
        roots.setdefault(root(w), []).append(w)
    root_clash = [v for v in roots.values() if len(v) > 1]
    bank = set(all_words)

    entries, md = [], ["# Shortlist for review", "",
                       "Pulled data only (definition / synonyms / antonyms from WordNet 3.1, rarity from wordfreq, "
                       "importance = number of source lists). ⚠ = will be fixed by hand in step 3.", ""]
    missing = []
    for t, name in TIER_NAMES.items():
        md += [f"## Tier {t}: {name} ({len(picks[t])} words)", "",
               "| # | Word | POS | Rarity | Imp. | Definition (pulled) | Synonyms | Antonyms | ⚠ |",
               "|---|---|---|---|---|---|---|---|---|"]
        for i, w in enumerate(picks[t], 1):
            r = raw.get(w)
            if r is None:
                wn = pull.wordnet_entry(w, idx, data)
            if w in sense:
                wn = pull.wordnet_entry(w, idx, data, sense[w])
                r = {**(r or {"word": w, "rarity": round(zipf_frequency(w, "en"), 2), "importance": 1,
                              "sources": ["(added by hand)"]}), **wn}
            if r is None:
                if not wn:
                    missing.append(w)
                    continue
                r = {"word": w, "rarity": round(zipf_frequency(w, "en"), 2), "importance": 1,
                     "sources": ["(added by hand)"], **wn}
            r = dict(r)
            r["antonyms"] = [a for a in r["antonyms"] if root(a) != root(w)]
            r["synonyms"] = [s for s in r["synonyms"] if root(s) != root(w)]
            r["tier"] = int(t)
            r["flags"] = flags_for(r, bank)
            entries.append(r)
            md.append(f"| {i} | **{w}** | {r['pos']} | {r['rarity']} | {r['importance']} | {r['definition']} | "
                      f"{', '.join(r['synonyms']) or '-'} | {', '.join(r['antonyms']) or '-'} | "
                      f"{'; '.join(r['flags']) or ''} |")
        md.append("")

    seen_defs = {}
    for e in entries:
        k = re.sub(r"[^a-z ]", "", e["definition"].lower())
        if k in seen_defs:
            e["flags"].append(f"same definition as {seen_defs[k]}")
            next(x for x in entries if x["word"] == seen_defs[k])["flags"].append(f"same definition as {e['word']}")
        seen_defs.setdefault(k, e["word"])
    (TOOLS / "shortlist-data.json").write_text(json.dumps(entries, indent=1, ensure_ascii=False))
    (TOOLS / "shortlist.md").write_text("\n".join(md))
    flagged = sum(1 for e in entries if any("root" in f or "bank word" in f for f in e["flags"]))
    print(f"{len(entries)} entries; missing from WordNet: {missing}; duplicates: {dupes}; "
          f"same-root clashes: {root_clash}; giveaway-flagged definitions: {flagged}", file=sys.stderr)


if __name__ == "__main__":
    main()
