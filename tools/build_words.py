#!/usr/bin/env python3
"""Build the word lists for Khmer Wordle.

Reads Khmer word lists from tools/sources/, splits every word into tiles
(the same way game.js does), groups words by board shape and writes
public/khmer-wordle/words.js. The daily answers are scrambled (XOR + base64) so the
list can't be read at a glance; game.js unscrambles them with the same key.

    python3 tools/build_words.py
    python3 tools/build_words.py --keep-phrases           # skip the khmer-nltk phrase filter
    python3 tools/build_words.py --corpus my_texts/*.txt   # add words from your own text (needs khmer-nltk)

Tile rules (must match game.js):
  * one tile per base consonant / independent vowel, dependent vowel, sign,
    and subscript (coeng + consonant)
  * main row in visual order: pre-base vowels (េ ែ ៃ) left of their consonant,
    other vowels and signs to the right
  * subscripts go under their consonant (row 1, a second one in row 2)
"""
import argparse
import base64
import random
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = Path(__file__).resolve().parent / "sources"

COENG = "្"
PRE_BASE = set("េែៃ")  # េ ែ ៃ
IGNORED = set("​‌‍឴឵﻿")


def is_cons(c):
    return "ក" <= c <= "អ"


def is_indep(c):
    return "ឣ" <= c <= "ឳ"


def is_dep(c):  # dependent vowels and signs, excluding coeng
    return ("ា" <= c <= "៑") or c in "៓៝"


def tiles(word):
    """Return [(symbol, col, row), ...] in slot order, or None if not a plain Khmer word."""
    chars = [c for c in word if c not in IGNORED]
    out, col, i = [], 0, 0
    while i < len(chars):
        c = chars[i]
        if not (is_cons(c) or is_indep(c)):
            return None
        base, subs, pre, post = c, [], [], []
        i += 1
        while i < len(chars):
            c = chars[i]
            if c == COENG and i + 1 < len(chars) and is_cons(chars[i + 1]):
                if pre or post:  # subscript after a vowel: malformed
                    return None
                subs.append(COENG + chars[i + 1])
                i += 2
            elif is_dep(c):
                (pre if c in PRE_BASE else post).append(c)
                i += 1
            else:
                break
        for v in pre:
            out.append((v, col, 0))
            col += 1
        out.append((base, col, 0))
        for r, s in enumerate(subs, 1):
            out.append((s, col, r))
        col += 1
        for v in post:
            out.append((v, col, 0))
            col += 1
    return out or None


def shape(t):
    """Board shape: one digit per main-row column = number of subscripts under it."""
    cols = max(c for _, c, _ in t) + 1
    subs = [0] * cols
    for _, c, r in t:
        if r:
            subs[c] = max(subs[c], r)
    return "".join(map(str, subs))


SCRAMBLE_KEY = b"peak-pixel"  # must match unscramble() in game.js


def scramble(text):
    data = text.encode("utf-8")
    return base64.b64encode(bytes(b ^ SCRAMBLE_KEY[i % len(SCRAMBLE_KEY)] for i, b in enumerate(data))).decode()


# Grammar words that turn a word into a phrase when joined to it (ធ្វើ+ឲ្យ, ពួក+គេ, ខាង+ក្រៅ).
# A word is treated as a phrase when it splits into two common words and one of them is in this list.
GRAMMAR = {
    "ខាង", "ពួក", "គ្នា", "ឲ្យ", "ឱ្យ", "បាន", "ឡើង", "វិញ", "ទៅ", "មក", "នេះ", "នោះ", "ណា", "ដែល",
    "ជា", "នូវ", "លោក", "អ្នក", "ទាំង", "គេ", "វា", "តែ", "ពី", "ថា", "គឺ", "មួយ", "ម្ដង", "ដល់", "កាន់",
    "ខែ",
}

# Pronouns, counters and question words. khmer-nltk tags these as nouns, but they aren't.
NOT_CONTENT_WORDS = {
    "ខ្ញុំ", "ខ្លួន", "គាត់", "ទ្រង់", "យើង", "នាង", "ឯង", "អញ", "គេ", "វា", "ពួកគេ", "អ្នក", "លោក",
    "នាក់", "ម្នាក់", "ហ្នឹង", "នានា", "នរណា", "ម៉េច", "ម្ដេច", "អ្វី", "ខ្លះ", "ទាំងអស់", "ឯណេះ", "ឯណោះ",
    "ប៉ុន្មាន", "ដូចម្ដេច", "ឯណា", "អ្នកណា", "ណាមួយ", "ប៉ុណ្ណោះ", "ប៉ុណ្ណេះ",
}


def read_list(path, with_freq=False):
    words = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip().lstrip("﻿")
        if not line or line.startswith("#"):
            continue
        parts = re.split(r"\s+", line)
        w = "".join(ch for ch in parts[0] if ch not in IGNORED)
        f = int(parts[1]) if with_freq and len(parts) > 1 and parts[1].isdigit() else 0
        words[w] = max(words.get(w, 0), f)
    return words


def corpus_counts(files):
    try:
        from khmernltk import word_tokenize
    except ImportError:
        sys.exit("--corpus needs khmer-nltk:  pip install khmer-nltk")
    counts = Counter()
    for f in files:
        for line in Path(f).read_text(encoding="utf-8").splitlines():
            if line.strip():
                counts.update(w for w in word_tokenize(line) if tiles(w))
    return counts


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--corpus", nargs="*", default=[], help="extra Khmer .txt files, split with khmer-nltk")
    ap.add_argument("--answers", type=int, default=1500, help="how many daily answers to keep")
    ap.add_argument("--min-tiles", type=int, default=4)
    ap.add_argument("--max-tiles", type=int, default=6)
    ap.add_argument("--min-group", type=int, default=20, help="min same-shape words for an answer")
    ap.add_argument("--exclude", default=str(SRC / "exclude.txt"), help="words never to use as answers")
    ap.add_argument("--include", default=str(SRC / "include.txt"),
                    help="words the khmer-nltk checks wrongly drop; they skip those checks")
    ap.add_argument("--keep-phrases", action="store_true",
                    help="skip the khmer-nltk checks (one word; noun, verb or adjective; not a phrase)")
    ap.add_argument("--pos", default="n,v,a",
                    help="parts of speech allowed for answers, as khmer-nltk tags them (n noun, v verb, a adjective)")
    ap.add_argument("--out", default=str(ROOT / "public" / "khmer-wordle" / "words.js"))
    args = ap.parse_args()

    freq = Counter(read_list(SRC / "seafreq.txt", with_freq=True))
    if args.corpus:
        freq.update(corpus_counts(args.corpus))
    icu = set(read_list(SRC / "icu-khmerdict.txt"))
    vocab = set(freq) | icu
    not_answers = set()
    for name in ("names.txt", "places.txt", "villages.txt"):
        not_answers |= set(read_list(SRC / name))
    if Path(args.exclude).exists():
        not_answers |= set(read_list(Path(args.exclude)))

    parsed = {w: t for w in vocab if (t := tiles(w))}
    groups = defaultdict(list)
    for w, t in parsed.items():
        groups[shape(t)].append(w)

    def good_answer(w):
        t = parsed.get(w)
        if not t or w in not_answers or w not in icu:  # answers must be in the curated ICU list too
            return False
        sh = shape(t)
        return (args.min_tiles <= len(t) <= args.max_tiles
                and len(sh) >= 3
                and max(sh) <= "1"                  # no double-stacked subscripts
                and len(groups[sh]) >= args.min_group)

    ranked = [w for w, _ in freq.most_common() if good_answer(w)]
    nlp = None
    if not args.keep_phrases:
        try:
            import logging
            logging.disable(logging.INFO)
            from khmernltk import word_tokenize, pos_tag
            from khmernltk.utils.data import seg_kcc
            nlp = (word_tokenize, pos_tag, seg_kcc)
        except ImportError:
            print("khmer-nltk not installed: answers may include phrases and other parts of speech (pip install khmer-nltk)")
    allowed_pos = set(args.pos.split(","))
    common = {w for w, _ in freq.most_common(3000)} & icu
    dropped = {"two words": [], "part of speech": [], "phrase": []}

    always_ok = set(read_list(Path(args.include))) if Path(args.include).exists() else set()

    def answer_problem(w):
        """Why w can't be a daily answer, or None. Needs khmer-nltk."""
        if w in always_ok:
            return None
        word_tokenize, pos_tag, seg_kcc = nlp
        if len(word_tokenize(w)) != 1:              # e.g. ហើយដែល
            return "two words"
        tags = pos_tag(w)
        if len(tags) != 1 or tags[0][1] not in allowed_pos or w in NOT_CONTENT_WORDS:   # e.g. ដូចជា, ពីលើ, ខ្ញុំ
            return "part of speech"
        ks = seg_kcc(w)                              # e.g. ធ្វើឲ្យ, ពួកគេ, ខាងក្រៅ
        for i in range(1, len(ks)):
            a, b = "".join(ks[:i]), "".join(ks[i:])
            if a in GRAMMAR and b in GRAMMAR:
                return "phrase"
            # one grammar word + one common word, long enough not to be a single word's syllables (សេ+វា)
            if ((a in GRAMMAR and b in common or b in GRAMMAR and a in common)
                    and len(a) + len(b) >= 5):
                return "phrase"
        return None

    answers = []
    for w in ranked:
        if len(answers) == args.answers:
            break
        problem = answer_problem(w) if nlp else None
        if problem:
            dropped[problem].append(w)
        else:
            answers.append(w)
    review = ROOT / "tools" / "answers-review.txt"
    with open(review, "w", encoding="utf-8") as f:
        f.write("# Daily answers in frequency order, then the words the checks dropped.\n"
                "# Add any answer you don't want to tools/sources/exclude.txt and rebuild.\n\n")
        f.write("## Answers\n" + "\n".join(answers) + "\n")
        for why, ws in dropped.items():
            f.write(f"\n## Dropped: {why}\n" + "\n".join(ws) + "\n")
    random.Random(1512).shuffle(answers)  # fixed seed: the daily order never changes between builds

    shapes = {shape(parsed[w]) for w in answers}
    guesses = sorted(w for sh in shapes for w in groups[sh])

    js = ("// Generated by tools/build_words.py. Do not edit by hand.\n"
          "window.KW_WORDS = {\n"
          f'  answersScrambled: "{scramble(" ".join(answers))}",\n'
          f'  guesses: "{" ".join(guesses)}"\n'
          "};\n")
    Path(args.out).write_text(js, encoding="utf-8")
    sizes = Counter(shape(parsed[w]) for w in answers)
    print(f"vocab {len(vocab)}, parsed {len(parsed)}, answers {len(answers)}, "
          f"guesses {len(guesses)}, shapes {len(shapes)}, {Path(args.out).stat().st_size // 1024} KB")
    print("dropped:", {k: len(v) for k, v in dropped.items()}, f"(list in {review.relative_to(ROOT)})")
    print("smallest answer groups:", sorted((len(groups[s]), s) for s in sizes)[:5])


if __name__ == "__main__":
    main()
