/* Dark ⇄ light terminal theme — no dependencies, no build step.
   The head of each page applies the saved theme before first paint; this file
   only wires the switch, keeps the browser chrome colour in step, and flips. */
(function () {
  "use strict";

  var root = document.documentElement;
  var KEY = "bc-theme";
  var toggles = document.querySelectorAll("[data-theme-toggle]");
  var meta = document.querySelector('meta[name="theme-color"]');
  var FLIP_MS = 520;

  if (!toggles.length) return;

  function current() {
    return root.getAttribute("data-theme") === "light" ? "light" : "dark";
  }

  function sync() {
    var light = current() === "light";
    Array.prototype.forEach.call(toggles, function (button) {
      button.setAttribute("aria-checked", light ? "true" : "false");
      button.setAttribute("title", light ? "Switch to dark mode" : "Switch to light mode");
    });
    if (meta) meta.setAttribute("content", light ? "#f4f0e6" : "#0b0d0e");
  }

  function apply(theme) {
    root.setAttribute("data-theme", theme);
    try {
      localStorage.setItem(KEY, theme);
    } catch (e) {
      /* storage can be blocked; the switch still works for this page */
    }
    sync();
  }

  function flipTo(theme) {
    var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduce) {
      root.classList.add("is-flipping");
      window.setTimeout(function () {
        root.classList.remove("is-flipping");
      }, FLIP_MS);
    }
    apply(theme);
  }

  Array.prototype.forEach.call(toggles, function (button) {
    button.addEventListener("click", function () {
      flipTo(current() === "light" ? "dark" : "light");
    });
  });

  /* Keep other open tabs in step (same-origin pages in other tabs). */
  window.addEventListener("storage", function (event) {
    if (event.key !== KEY) return;
    root.setAttribute("data-theme", event.newValue === "light" ? "light" : "dark");
    sync();
  });

  sync();
})();
