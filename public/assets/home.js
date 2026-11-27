// Home page: language and theme buttons.
(function () {
  var T = {
    en: {
      switchLang: "ខ្មែរ", switchLangAria: "ប្ដូរទៅភាសាខ្មែរ", toDark: "Switch to dark mode", toLight: "Switch to light mode",
      tagline: "Small Khmer games to play in your browser.", byline: "Made by Sun Sovisal",
      wordleDesc: "Guess the Khmer word of the day in six tries. Subscripts and vowels sit where you see them.",
      play: "Play", soon: "More games coming soon", site: "sunsovisal.com", title: "ល្បែង · Khmer word games by Sun Sovisal"
    },
    km: {
      switchLang: "EN", switchLangAria: "Switch to English", toDark: "ប្ដូរទៅផ្ទៃងងឹត", toLight: "ប្ដូរទៅផ្ទៃភ្លឺ",
      tagline: "ល្បែងខ្មែរតូចៗ សម្រាប់លេងកម្សាន្តលើកម្មវិធីរុករក។", byline: "បង្កើតដោយ Sun Sovisal",
      wordleDesc: "ទាយពាក្យខ្មែរប្រចាំថ្ងៃឱ្យត្រូវក្នុងប្រាំមួយដង។ ជើង និងស្រៈ ស្ថិតនៅកន្លែងដែលអ្នកមើលឃើញ។",
      play: "លេង", soon: "ល្បែងថ្មីៗនឹងមកដល់ឆាប់ៗ", site: "sunsovisal.com", title: "ល្បែង · ល្បែងពាក្យខ្មែរ ដោយ Sun Sovisal"
    }
  };
  var store = {
    get: function (k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  var root = document.documentElement;
  var lang = store.get("kw-lang");
  if (lang !== "en" && lang !== "km") lang = (navigator.language || "").toLowerCase().indexOf("km") === 0 ? "km" : "en";
  var dark = matchMedia("(prefers-color-scheme: dark)");
  var theme = function () { return root.dataset.theme || (dark.matches ? "dark" : "light"); };

  function apply() {
    root.lang = lang;
    document.title = T[lang].title;
    document.querySelectorAll("[data-t]").forEach(function (el) { el.textContent = T[lang][el.dataset.t]; });
    document.querySelectorAll("[data-t-aria]").forEach(function (el) { el.setAttribute("aria-label", T[lang][el.dataset.tAria]); });
    var isDark = theme() === "dark", b = document.getElementById("btn-theme");
    b.classList.toggle("is-dark", isDark);
    b.setAttribute("aria-label", T[lang][isDark ? "toLight" : "toDark"]);
    document.querySelector('meta[name="theme-color"]').content = isDark ? "#111A29" : "#E9EEF2";
  }
  document.getElementById("btn-lang").addEventListener("click", function () {
    lang = lang === "km" ? "en" : "km"; store.set("kw-lang", lang); apply();
  });
  document.getElementById("btn-theme").addEventListener("click", function () {
    root.dataset.theme = theme() === "dark" ? "light" : "dark"; store.set("kw-theme", root.dataset.theme); apply();
  });
  if (dark.addEventListener) dark.addEventListener("change", apply);
  apply();
})();
