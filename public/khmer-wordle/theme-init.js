// Applies the saved theme and language before the page draws, so nothing flashes.
// Loaded in <head> on purpose (not deferred).
(function () {
  try {
    var th = JSON.parse(localStorage.getItem("kw-theme")), lg = JSON.parse(localStorage.getItem("kw-lang"));
    if (th === "light" || th === "dark") document.documentElement.dataset.theme = th;
    if (lg === "en" || lg === "km") document.documentElement.lang = lg;
  } catch (e) {}
})();
