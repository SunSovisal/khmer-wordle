"use strict";
(() => {
  // ---------- Khmer tiles (must match tools/build_words.py) ----------
  const COENG = "្";
  const PRE = new Set(["េ", "ែ", "ៃ"]); // េ ែ ៃ sit left of their consonant
  const IGN = new Set(["​", "‌", "‍", "឴", "឵", "﻿"]);
  const isCons = c => c >= "ក" && c <= "អ";
  const isIndep = c => c >= "ឣ" && c <= "ឳ";
  // Pieces people often use to build the wrap-around vowels ើ ោ ៅ ៀ ឿ (e.g. េ + ី). Tapping one
  // that can't go in the box shows a hint that those vowels are a single key.
  const VOWEL_PIECES = new Set(["\u17C1", "\u17B8", "\u17B6", "\u17B7", "\u17B9", "\u17BB", "\u17BC"]); // េ ី ា ិ ឹ ុ ូ
  const isDep = c => (c >= "ា" && c <= "៑") || c === "៓" || c === "៝";

  // word -> [{s, col, row}] in slot order, or null
  function tiles(word) {
    const ch = [...word].filter(c => !IGN.has(c));
    const out = [];
    let col = 0, i = 0;
    while (i < ch.length) {
      let c = ch[i];
      if (!(isCons(c) || isIndep(c))) return null;
      const base = c, subs = [], pre = [], post = [];
      i++;
      while (i < ch.length) {
        c = ch[i];
        if (c === COENG && i + 1 < ch.length && isCons(ch[i + 1])) {
          if (pre.length || post.length) return null;
          subs.push(COENG + ch[i + 1]);
          i += 2;
        } else if (isDep(c)) {
          (PRE.has(c) ? pre : post).push(c);
          i++;
        } else break;
      }
      for (const v of pre) out.push({ s: v, col: col++, row: 0 });
      out.push({ s: base, col, row: 0 });
      subs.forEach((s, r) => out.push({ s, col, row: r + 1 }));
      col++;
      for (const v of post) out.push({ s: v, col: col++, row: 0 });
    }
    return out.length ? out : null;
  }
  function shapeOf(t) {
    const cols = Math.max(...t.map(x => x.col)) + 1;
    const subs = Array(cols).fill(0);
    for (const x of t) if (x.row) subs[x.col] = Math.max(subs[x.col], x.row);
    return subs.join("");
  }
  // what a tile or key shows: subscripts as full letters, vowels/signs on a dotted circle
  const label = s => s.length === 2 ? s[1] : (isDep(s) ? "◌" + s : s);
  const kind = s => s.length === 2 ? "sub" : isDep(s) ? (s <= "ៅ" ? "vowel" : "sign") : "letter";
  const order = s => s.codePointAt(s.length - 1);

  // ---------- storage ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
  };

  // ---------- language & theme ----------
  const STR = window.KW_I18N;
  let lang = store.get("kw-lang", null);
  if (lang !== "en" && lang !== "km") lang = (navigator.language || "").toLowerCase().startsWith("km") ? "km" : "en";
  const KM_DIGITS = "០១២៣៤៥៦៧៨៩";
  const num = n => lang === "km" ? String(n).replace(/[0-9]/g, d => KM_DIGITS[d]) : String(n);
  function tr(key, vars = {}) {
    const s = (STR[lang] && STR[lang][key]) || STR.en[key] || key;
    return s.replace(/\{(\w+)\}/g, (_, k) => k === "x" ? vars[k] : num(vars[k]));
  }
  function applyLang() {
    document.documentElement.lang = lang;
    document.querySelectorAll("[data-i18n]").forEach(el => { el.textContent = tr(el.dataset.i18n); });
    document.querySelectorAll("[data-i18n-aria]").forEach(el => el.setAttribute("aria-label", tr(el.dataset.i18nAria)));
    document.title = lang === "km" ? "ពាក្យ · ល្បែងទាយពាក្យខ្មែរប្រចាំថ្ងៃ | Khmer Wordle" : "ពាក្យ · Khmer Wordle | ល្បែងទាយពាក្យខ្មែរប្រចាំថ្ងៃ";
    updateThemeBtn();
  }
  function switchLang() {
    lang = lang === "km" ? "en" : "km";
    store.set("kw-lang", lang);
    applyLang();
    render();
  }

  const darkQuery = matchMedia("(prefers-color-scheme: dark)");
  const currentTheme = () => document.documentElement.dataset.theme || (darkQuery.matches ? "dark" : "light");
  function updateThemeBtn() {
    const dark = currentTheme() === "dark";
    const b = document.getElementById("btn-theme");
    b.classList.toggle("is-dark", dark);
    b.setAttribute("aria-label", tr(dark ? "toLight" : "toDark"));
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = dark ? "#111A29" : "#E9EEF2";
  }
  function toggleTheme() {
    const next = currentTheme() === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    store.set("kw-theme", next);
    updateThemeBtn();
  }
  if (darkQuery.addEventListener) darkQuery.addEventListener("change", updateThemeBtn);

  // ---------- data ----------
  // The answer list is scrambled in words.js so it can't be read at a glance (see tools/build_words.py).
  function unscramble(b64) {
    const key = new TextEncoder().encode("peak-pixel");
    const bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i) ^ key[i % key.length];
    return new TextDecoder().decode(bytes);
  }
  const ANSWERS = (window.KW_WORDS.answersScrambled
    ? unscramble(window.KW_WORDS.answersScrambled)
    : window.KW_WORDS.answers).split(" ");
  const GUESSES = window.KW_WORDS.guesses.split(" ");
  const MAX_TRIES = 6;
  const EPOCH = new Date(2026, 10, 27); // puzzle #1 = 27 Nov 2026 (local time)
  const dayNumber = d => Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - EPOCH) / 864e5);

  // ---------- state ----------
  let G; // current game
  const $ = id => document.getElementById(id);

  function newGame(answerWord, mode, day) {
    const t = tiles(answerWord);
    const shape = shapeOf(t);
    const cands = [];
    for (const w of GUESSES) {
      const wt = tiles(w);
      if (wt && wt.length === t.length && shapeOf(wt) === shape) cands.push({ w, s: wt.map(x => x.s) });
    }
    if (!cands.some(c => c.w === answerWord)) cands.push({ w: answerWord, s: t.map(x => x.s) });
    G = {
      mode, day, word: answerWord, layout: t, answer: t.map(x => x.s), cands,
      rows: 1 + Math.max(0, ...t.map(x => x.row)), cols: Math.max(...t.map(x => x.col)) + 1,
      guesses: [], results: [], cur: Array(t.length).fill(null), sel: 0, over: false, won: false
    };
  }

  function score(g, a) {
    const res = Array(a.length).fill("absent"), left = {};
    a.forEach((s, i) => { if (g[i] === s) res[i] = "correct"; else left[s] = (left[s] || 0) + 1; });
    g.forEach((s, i) => { if (res[i] !== "correct" && left[s] > 0) { res[i] = "present"; left[s]--; } });
    return res;
  }

  // symbols that can go in `slot` and still make a real word with the other filled slots
  function allowed(slot) {
    const ok = new Set();
    for (const c of G.cands) {
      if (G.cur.every((s, i) => i === slot || !s || c.s[i] === s)) ok.add(c.s[slot]);
    }
    return ok;
  }

  function keyStates() {
    const rank = { absent: 1, present: 2, correct: 3 }, st = {};
    G.guesses.forEach((g, gi) => g.forEach((s, i) => {
      const r = G.results[gi][i];
      if (!st[s] || rank[r] > rank[st[s]]) st[s] = r;
    }));
    return st;
  }

  // ---------- rendering ----------
  // Size tiles so all six boards fit the space left over. Boards can sit 1, 2 or 3 across:
  // a short word on a phone fits better two-up than in one tall column. Pick whichever
  // arrangement gives the biggest tiles. Units are tile sizes (t):
  //   board width  = cols + .09 * (cols - 1)          board height = 1 + .71 * subscript rows
  //   gap between boards across = .8, down = .15 (one column) or .35 (several)
  function fit() {
    if (!G) return;
    const el = $("boards");
    const W = el.clientWidth - 8, H = el.clientHeight - 12;
    if (W <= 0 || H <= 0) return;
    const bw = G.cols + 0.09 * (G.cols - 1), bh = 1 + 0.71 * (G.rows - 1);
    let best = { t: 0, n: 1 };
    for (let n = 1; n <= 3; n++) {
      const down = Math.ceil(MAX_TRIES / n), vgap = n === 1 ? 0.15 : 0.35;
      const t = Math.min(80, W / (n * bw + 0.8 * (n - 1)), H / (down * bh + (down - 1) * vgap));
      if (t > best.t + 3) best = { t, n, vgap };  // only go wider for a real gain
    }
    // 92% of the largest size that fits leaves breathing room; no lower limit, so it can never overflow
    const t = Math.floor(Math.min(64, best.t * 0.92));
    el.style.setProperty("--t", t + "px");
    el.style.setProperty("--bcols", best.n);
    el.style.setProperty("--bgap", Math.round(t * best.vgap) + "px");
    el.style.setProperty("--bcgap", Math.round(t * 0.8) + "px");
  }

  function renderBoards(flipRow = -1) {
    const el = $("boards");
    el.textContent = "";
    for (let r = 0; r < MAX_TRIES; r++) {
      const b = document.createElement("div");
      const isCur = !G.over && r === G.guesses.length;
      b.className = "board" + (isCur ? " current" : "") + (r > G.guesses.length || (G.over && r >= G.guesses.length) ? " future" : "");
      b.style.setProperty("--cols", G.cols);
      // (repeat(0, …) is invalid CSS, so the rows are set here rather than in style.css)
      b.style.gridTemplateRows = "var(--t)" + (G.rows > 1 ? ` repeat(${G.rows - 1}, calc(var(--t) * .62))` : "");
      b.setAttribute("role", "group");
      b.setAttribute("aria-label", r < G.guesses.length ? tr("guessN", { n: r + 1 }) : isCur ? tr("current") : tr("guessEmpty", { n: r + 1 }));
      G.layout.forEach((pos, i) => {
        const t = document.createElement("div");
        let s = null, st = "";
        if (r < G.guesses.length) { s = G.guesses[r][i]; st = G.results[r][i]; }
        else if (isCur) s = G.cur[i];
        t.className = "tile" + (pos.row ? " sub" : "") + (s ? " filled" : "") + (st ? " s-" + st : "");
        t.style.gridColumn = pos.col + 1;
        t.style.gridRow = pos.row + 1;
        t.textContent = s ? label(s) : "";
        if (r === flipRow) { t.classList.add("flip"); t.style.animationDelay = i * 110 + "ms"; }
        if (isCur) {
          if (i === G.sel) t.classList.add("sel");
          t.tabIndex = 0;
          t.setAttribute("role", "button");
          t.setAttribute("aria-label", tr("box", { n: i + 1 }) + (pos.row ? ", " + tr("under") : "") + (s ? ": " + label(s) : ", " + tr("empty")));
          t.addEventListener("click", () => { G.sel = i; render(); });
          t.addEventListener("keydown", e => { if (e.key === " ") { e.preventDefault(); G.sel = i; render(); } });
        }
        b.appendChild(t);
      });
      el.appendChild(b);
    }
    fit();
    const cur = el.querySelector(".current");
    if (cur) cur.scrollIntoView({ block: "nearest" });
  }

  // iPhone Khmer keyboard (standard NiDA positions). Two-character keys like ាំ ុះ are left out:
  // each box holds one character, so ា and ំ are typed separately.
  const LAYERS = {
    base: [
      "ឆ ឹ េ រ ត យ ុ ិ ោ ផ ៀ",
      "ា ស ដ ថ ង ហ ្ ក ល ើ ់",
      "⇧ ឋ ខ ច វ ប ន ម ៊ ⌫"
    ],
    shift: [
      "ឈ ឺ ែ ឬ ទ ួ ូ ី ៅ ភ ឿ",
      "ៃ ឌ ធ អ ះ ញ គ ឡ ៈ ៉",
      "⇧ ឍ ឃ ជ ព ណ ំ ⌫"
    ],
    extra: [
      "ឥ ឦ ឧ ឩ ឪ ឫ ឭ ឮ ឯ ឰ",
      "ឱ ឲ ឳ ឝ ឞ ៌ ៍ ៎ ៏ ័",
      "៑ ៓ ៝ ⌫"
    ]
  };
  let layer = "base";

  // the subscript box under the selected box's letter (or the one just before it)
  function subBoxFor(i) {
    for (const j of [i, i - 1]) {
      if (j < 0) continue;
      const col = G.layout[j].col;
      const k = G.layout.findIndex((p, n) => p.col === col && p.row > 0 && !G.cur[n]);
      if (k >= 0) return k;
    }
    return -1;
  }

  function coeng() {
    if (G.over || G.busy || G.layout[G.sel].row) return;
    const k = subBoxFor(G.sel);
    if (k < 0) { toast(tr("noBoxUnder")); return; }
    G.sel = k;
    render();
  }

  function renderKeys() {
    const el = $("keys");
    el.textContent = "";
    const ok = allowed(G.sel);
    const st = keyStates();
    const underBox = G.layout[G.sel].row > 0;
    const mk = (cls, text, aria, fn, disabled) => {
      const b = document.createElement("button");
      b.className = "key " + cls;
      b.textContent = text;
      if (aria) b.setAttribute("aria-label", aria);
      if (disabled) b.disabled = true; else b.addEventListener("click", fn);
      return b;
    };
    for (const line of LAYERS[layer]) {
      const row = document.createElement("div");
      row.className = "key-row";
      for (const c of line.split(" ")) {
        if (c === "⇧") {
          const on = layer === "shift";
          const b = mk("k-wide" + (on ? " k-on" : ""), "⇧", tr("shift"), () => { layer = on ? "base" : "shift"; renderKeys(); });
          b.setAttribute("aria-pressed", on);
          row.appendChild(b);
        } else if (c === "⌫") {
          row.appendChild(mk("k-wide", "⌫", tr("clear"), back));
        } else if (c === COENG) {
          row.appendChild(mk("k-coeng" + (underBox ? " k-on" : ""), "\u25cc" + COENG, tr("coeng"), coeng, underBox));
        } else {
          const sym = underBox && isCons(c) ? COENG + c : c;
          const can = ok.has(sym);
          const state = st[sym];
          const shown = isDep(c) ? "\u25cc" + c : c;
          const hint = !can && VOWEL_PIECES.has(c);  // looks greyed out, but explains the wrap-around vowels
          const key = mk((underBox && isCons(c) ? "k-sub" : "") + (state ? " s-" + state : "") + (hint ? " k-off" : ""),
            shown,
            (underBox && isCons(c) ? tr("keySub", { x: c }) : c) + (state ? ", " + tr(state) : "") + (can ? "" : ", " + tr("notPossible")),
            can ? () => { put(sym); if (layer === "shift") { layer = "base"; renderKeys(); } }
                : () => toast(tr("vowelHint"), 3500),
            !can && !hint);
          if (hint) key.setAttribute("aria-disabled", "true");
          key.dataset.l = shown;
          row.appendChild(key);
        }
      }
      el.appendChild(row);
    }
    const last = document.createElement("div");
    last.className = "key-row";
    last.appendChild(mk("k-layer", layer === "extra" ? "កខគ" : "ឥឦឧ",
      layer === "extra" ? tr("toLetters") : tr("toRare"), () => { layer = layer === "extra" ? "base" : "extra"; renderKeys(); }));
    last.appendChild(mk("k-enter", tr("check"), null, submit, G.cur.some(s => !s)));
    el.appendChild(last);
  }

  function render(flipRow) {
    $("panel").hidden = G.over;
    $("end").hidden = !G.over;
    $("mode-line").textContent = G.mode === "daily"
      ? tr("daily", { n: G.day + 1 })
      : tr("practice");
    if (!G.over) renderKeys(); else renderEnd();
    renderBoards(flipRow);
  }

  function renderEnd() {
    $("end-result").textContent = G.won
      ? (G.guesses.length === 1 ? tr("firstTry") : tr("solvedIn", { n: G.guesses.length }))
      : tr("outOfTries");
    $("end-word").textContent = G.word;
    $("btn-share").hidden = G.mode !== "daily";
    $("btn-practice").textContent = G.mode === "daily" ? tr("playRandom") : tr("playAnother");
    $("end-next").textContent = G.mode === "daily" ? nextText() : "";
  }

  function nextText() {
    const now = new Date(), next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const m = Math.ceil((next - now) / 6e4);
    return tr("nextIn", { h: Math.floor(m / 60), m: m % 60 });
  }

  let toastTimer;
  function toast(msg, ms = 1800, isWord = false) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.toggle("word", isWord);
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.classList.remove("show"); t.textContent = ""; }, ms);
  }

  // ---------- input ----------
  function nextEmpty(from) {
    for (let k = 1; k <= G.cur.length; k++) {
      const i = (from + k) % G.cur.length;
      if (!G.cur[i]) return i;
    }
    return from;
  }

  function put(s) {
    if (G.over || G.busy || !allowed(G.sel).has(s)) return;
    G.cur[G.sel] = s;
    G.sel = nextEmpty(G.sel);
    render();
  }

  function back() {
    if (G.over || G.busy) return;
    if (!G.cur[G.sel]) {
      for (let i = G.sel - 1; i >= 0; i--) if (G.cur[i]) { G.sel = i; break; }
    }
    G.cur[G.sel] = null;
    render();
  }

  function submit() {
    if (G.over || G.busy) return;
    if (G.cur.some(s => !s)) { shake(); toast(tr("fillAll")); return; }
    const cand = G.cands.find(c => c.s.every((s, i) => s === G.cur[i]));
    if (!cand) { shake(); toast(tr("notWord")); return; }
    const res = score(G.cur, G.answer);
    G.guesses.push(G.cur.slice());
    G.results.push(res);
    G.cur = Array(G.answer.length).fill(null);
    G.sel = 0;
    G.won = res.every(r => r === "correct");
    G.over = G.won || G.guesses.length === MAX_TRIES;
    if (G.mode === "daily") {
      store.set("kw-daily", { day: G.day, guesses: G.guesses });
      if (G.over) recordStats();
    }
    const row = G.guesses.length - 1;
    const wait = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : G.answer.length * 110 + 450;
    const over = G.over;
    G.over = false; // keep the board visible while tiles flip
    G.busy = true;
    renderBoards(row);
    setTimeout(() => {
      G.over = over;
      G.busy = false;
      if (!over) toast(cand.w, 1400, true);
      render();
    }, wait);
  }

  function shake() {
    const b = $("boards").querySelector(".current");
    if (!b) return;
    b.classList.remove("shake"); void b.offsetWidth; b.classList.add("shake");
  }

  document.addEventListener("keydown", e => {
    if (document.querySelector("dialog[open]") || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "Enter") { if (!e.target.closest || !e.target.closest("button")) { e.preventDefault(); submit(); } return; }
    if (e.key === "Backspace") { e.preventDefault(); back(); return; }
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      G.sel = (G.sel + (e.key === "ArrowLeft" ? -1 : 1) + G.cur.length) % G.cur.length;
      render(); return;
    }
    const k = e.key;
    if (k.length !== 1 || k < "ក" || k > "៿") return;
    e.preventDefault();
    if (k === COENG) { pendingCoeng = true; if (!G.layout[G.sel].row) coeng(); return; }
    const s = pendingCoeng && isCons(k) ? COENG + k : k;
    pendingCoeng = false;
    if (!allowed(G.sel).has(s)) {
      // try the box under the selected letter for a subscript, else just say no
      const j = G.layout.findIndex((p, i) => !G.cur[i] && allowed(i).has(s) && (s.length === 2) === (p.row > 0));
      if (j < 0) { VOWEL_PIECES.has(s) ? toast(tr("vowelHint"), 3500) : toast(tr("cantGo", { x: label(s) })); return; }
      G.sel = j;
    }
    put(s);
  });
  let pendingCoeng = false;

  // ---------- stats & share ----------
  // Saved stats are untrusted: keep only whole, non-negative numbers.
  const count = v => (Number.isFinite(+v) && +v >= 0 ? Math.floor(+v) : 0);
  function loadStats() {
    const s = store.get("kw-stats", null) || {};
    const dist = Array.isArray(s.dist) ? s.dist : [];
    return {
      played: count(s.played), wins: count(s.wins), streak: count(s.streak), best: count(s.best),
      dist: [0, 1, 2, 3, 4, 5].map(i => count(dist[i])),
      last: Number.isInteger(s.last) ? s.last : null,
      lastWin: Number.isInteger(s.lastWin) ? s.lastWin : null
    };
  }

  function recordStats() {
    const s = loadStats();
    if (s.last === G.day) return;
    s.played++;
    if (G.won) {
      s.wins++;
      s.streak = s.lastWin === G.day - 1 ? s.streak + 1 : 1;
      s.best = Math.max(s.best, s.streak);
      s.dist[G.guesses.length - 1]++;
      s.lastWin = G.day;
    } else s.streak = 0;
    s.last = G.day;
    store.set("kw-stats", s);
  }

  const make = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };

  function showStats() {
    const s = loadStats();
    const pct = s.played ? Math.round(100 * s.wins / s.played) : 0;
    const box = $("stats");
    box.textContent = "";
    for (const [n, l] of [[s.played, tr("played")], [pct, tr("winPct")], [s.streak, tr("streak")], [s.best, tr("best")]]) {
      const d = make("div");
      d.append(make("b", null, num(n)), make("span", null, l));
      box.appendChild(d);
    }
    const max = Math.max(1, ...s.dist);
    const today = G.mode === "daily" && G.over && G.won ? G.guesses.length - 1 : -1;
    const dist = $("dist");
    dist.textContent = "";
    s.dist.forEach((n, i) => {
      const row = make("div", "dist-row");
      const bar = make("span", "dist-bar" + (i === today ? " today" : ""), num(n));
      bar.style.width = Math.max(8, 100 * n / max) + "%";
      row.append(make("span", null, num(i + 1)), bar);
      dist.appendChild(row);
    });
    $("dlg-stats").showModal();
  }

  async function share() {
    const sq = { correct: "🟩", present: "🟨", absent: "⬛" };
    const lines = G.results.map(r => r.map(x => sq[x]).join(""));
    const text = `ពាក្យ Khmer Wordle #${G.day + 1} ${G.won ? G.guesses.length : "X"}/${MAX_TRIES}\n${lines.join("\n")}\n${location.href.split("#")[0]}`;
    try {
      if (navigator.share) { await navigator.share({ text }); return; }
      await navigator.clipboard.writeText(text);
      toast(tr("copied"));
    } catch (e) {
      if (e && e.name === "AbortError") return;
      toast(tr("shareFail"), 2500);
    }
  }

  // ---------- start ----------
  function startDaily() {
    const day = dayNumber(new Date());
    const n = ANSWERS.length;
    newGame(ANSWERS[((day % n) + n) % n], "daily", day);
    const saved = store.get("kw-daily", null);
    if (saved && saved.day === day) {
      for (const g of saved.guesses) {
        if (!Array.isArray(g) || g.length !== G.answer.length || !g.every(x => typeof x === "string" && x.length <= 2)) break;
        const res = score(g, G.answer);
        G.guesses.push(g); G.results.push(res);
        if (res.every(r => r === "correct")) { G.won = true; break; }
      }
      G.over = G.won || G.guesses.length >= MAX_TRIES;
    }
    render();
  }

  function startPractice() {
    newGame(ANSWERS[Math.floor(Math.random() * ANSWERS.length)], "practice", -1);
    render();
  }

  $("btn-share").addEventListener("click", share);
  $("btn-practice").addEventListener("click", startPractice);
  $("btn-help").addEventListener("click", () => $("dlg-help").showModal());
  $("btn-lang").addEventListener("click", switchLang);
  $("btn-theme").addEventListener("click", toggleTheme);
  $("btn-stats").addEventListener("click", showStats);
  if ("ResizeObserver" in window) new ResizeObserver(fit).observe($("boards"));
  else addEventListener("resize", fit);

  // console helpers for testing: KW.tiles("ក្មេង"), KW.play("ក្មេង")
  window.KW = { tiles, shapeOf, score, play: w => { newGame(w, "practice", -1); render(); } };
  applyLang();
  startDaily();
  if (!store.get("kw-seen-help", false)) { store.set("kw-seen-help", true); $("dlg-help").showModal(); }
})();
