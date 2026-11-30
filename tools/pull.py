#!/usr/bin/env python3
"""Stage 0, step 1: merge open word lists + WordNet 3.1 + wordfreq into tools/raw-words.json.

Run:  tools/.venv/bin/python -I tools/pull.py
Needs the sources downloaded into tools/sources/ (see CREDITS.md). Sources are parsed
as text only: nothing in them is executed.
"""
import json, re, sys
from pathlib import Path
from wordfreq import zipf_frequency

TOOLS = Path(__file__).resolve().parent
SRC = TOOLS / "sources"
OUT = TOOLS / "raw-words.json"

# Zipf band for "hard but real" words. ~3.6+ is everyday vocabulary; <1.5 is mostly obscure.
ZIPF_MAX = 3.6
ZIPF_MIN = 1.3

WORD_RE = re.compile(r"^[a-z]{4,}$")


# ---------- word lists ----------
def load_testwords():
    text = (SRC / "testwords/testwords.js").read_text(encoding="utf-8")
    body = text[text.index("var words = {"):]
    sat = body[body.index("sat:"):body.index("toefl:")]
    toefl = body[body.index("toefl:"):]
    toefl = toefl[:toefl.index("]")]
    grab = lambda s: {w.strip().lower() for w in re.findall(r"['\"]([^'\"]+)['\"]", s)}
    return grab(sat), grab(toefl)


def load_kylebing(name):
    words = set()
    for line in (SRC / "kylebing" / name).read_text(encoding="utf-8").splitlines():
        w = line.split("\t", 1)[0].strip().lower()
        if w:
            words.add(w)
    return words


# ---------- WordNet ----------
POS_FILES = {"n": "noun", "v": "verb", "a": "adj"}
POS_NAME = {"n": "noun", "v": "verb", "a": "adjective", "s": "adjective"}


def load_index(pos):
    idx = {}
    for line in (SRC / f"wordnet/dict/index.{POS_FILES[pos]}").read_text(encoding="latin-1").splitlines():
        if line.startswith(" "):
            continue
        parts = line.split()
        lemma, _, synset_cnt, p_cnt = parts[0], parts[1], int(parts[2]), int(parts[3])
        rest = parts[4 + p_cnt:]
        tagsense_cnt = int(rest[1])
        offsets = rest[2:2 + synset_cnt]
        idx[lemma] = {"offsets": offsets, "tagged": tagsense_cnt}
    return idx


class Data:
    def __init__(self, pos):
        self.f = open(SRC / f"wordnet/dict/data.{POS_FILES[pos]}", "rb")

    def synset(self, offset):
        self.f.seek(int(offset))
        line = self.f.readline().decode("latin-1")
        head, _, gloss = line.partition(" | ")
        p = head.split()
        ss_type = p[2]
        w_cnt = int(p[3], 16)
        words = [p[4 + 2 * i].lower() for i in range(w_cnt)]
        i = 4 + 2 * w_cnt
        ptr_cnt = int(p[i]); i += 1
        ptrs = []
        for _ in range(ptr_cnt):
            sym, off, ppos, st = p[i:i + 4]; i += 4
            ptrs.append((sym, off, ppos, int(st[:2], 16), int(st[2:], 16)))
        return {"type": ss_type, "words": words, "ptrs": ptrs, "gloss": gloss.strip()}


def clean_word(w):
    return re.sub(r"\(.*?\)$", "", w).replace("_", " ")


def split_gloss(gloss):
    """WordNet gloss = 'definition; more definition; "example" ...'. Keep only the definition."""
    definition = gloss.split('"', 1)[0].strip().rstrip(";").strip()
    return definition


def wordnet_entry(word, idx, data, choose=None):
    """Pick the POS with the most sense-tagged usage, then its first (most common) sense.
    choose="v1" forces part of speech v and sense index 1 (see "_sense" in shortlist.json)."""
    best = None
    if choose:
        e = idx[choose[0]].get(word)
        if e:
            best = (None, choose[0], e)
    for pos in ("a", "v", "n") if best is None else ():
        e = idx[pos].get(word)
        if not e:
            continue
        score = (e["tagged"], {"a": 2, "v": 1, "n": 0}[pos])
        if best is None or score > best[0]:
            best = (score, pos, e)
    if not best:
        return None
    _, pos, e = best
    ss = data[pos].synset(e["offsets"][int(choose[1:]) if choose else 0])
    synonyms = [clean_word(w) for w in ss["words"] if clean_word(w) != word]
    antonyms = []
    for sym, off, ppos, src, _tgt in ss["ptrs"]:
        tpos = "a" if ppos in ("a", "s") else ppos
        if tpos not in data:
            continue
        if sym == "!":  # antonym (lexical pointer)
            antonyms += [clean_word(w) for w in data[tpos].synset(off)["words"][:1]]
        if sym == "&" and len(synonyms) < 4:  # adjective "similar to"
            synonyms += [clean_word(w) for w in data[tpos].synset(off)["words"][:2]]
    if not antonyms and ss["type"] == "s":  # satellite adj: borrow antonym from head
        for sym, off, ppos, *_ in ss["ptrs"]:
            if sym == "&":
                head = data["a"].synset(off)
                for s2, o2, p2, *_ in head["ptrs"]:
                    if s2 == "!":
                        antonyms += [clean_word(w) for w in data["a"].synset(o2)["words"][:1]]
                break
    dedupe = lambda xs: [x for i, x in enumerate(xs) if x and x != word and " " not in x and x not in xs[:i]]
    all_senses = len(e["offsets"])
    return {
        "pos": POS_NAME[ss["type"]],
        "definition": split_gloss(ss["gloss"]),
        "synonyms": dedupe(synonyms)[:4],
        "antonyms": dedupe(antonyms)[:3],
        "senses": all_senses,
        "tagged": e["tagged"],
    }


# ---------- near-duplicate roots ----------
SUFFIXES = ("ousness", "iveness", "ation", "ition", "ment", "ness", "ance", "ence", "ious",
            "ous", "ive", "ity", "ate", "ize", "ise", "ing", "ion", "al", "ic", "ly", "ed", "y", "e")


def stem(w):
    for s in SUFFIXES:
        if w.endswith(s) and len(w) - len(s) >= 5:
            w = w[: -len(s)]
            break
    return w[:6]


def main():
    tw_sat, tw_toefl = load_testwords()
    kb_sat = load_kylebing("7 SAT-乱序.txt")
    kb_toefl = load_kylebing("6 托福-乱序.txt")
    lists = {"testwords-sat": tw_sat, "testwords-toefl": tw_toefl,
             "kylebing-sat": kb_sat, "kylebing-toefl": kb_toefl}
    print({k: len(v) for k, v in lists.items()}, file=sys.stderr)

    idx = {p: load_index(p) for p in POS_FILES}
    data = {p: Data(p) for p in POS_FILES}

    candidates = {w for w in tw_sat | kb_sat if WORD_RE.match(w)}
    rows = []
    for w in sorted(candidates):
        z = zipf_frequency(w, "en")
        if not (ZIPF_MIN <= z <= ZIPF_MAX):
            continue
        wn = wordnet_entry(w, idx, data)
        if not wn or not wn["definition"]:
            continue
        sources = [k for k, s in lists.items() if w in s]
        rows.append({"word": w, "rarity": round(z, 2), "importance": len(sources),
                     "sources": sources, **wn})

    # keep one word per root: the most important, then the most common (more learnable)
    by_root = {}
    for r in rows:
        k = stem(r["word"])
        cur = by_root.get(k)
        if cur is None or (r["importance"], r["rarity"]) > (cur["importance"], cur["rarity"]):
            by_root[k] = r
    dropped = len(rows) - len(by_root)
    rows = sorted(by_root.values(), key=lambda r: (-r["importance"], r["rarity"]))

    OUT.write_text(json.dumps(rows, indent=1, ensure_ascii=False), encoding="utf-8")
    print(f"{len(rows)} candidates written to {OUT.name} ({dropped} same-root duplicates dropped)", file=sys.stderr)


if __name__ == "__main__":
    main()
