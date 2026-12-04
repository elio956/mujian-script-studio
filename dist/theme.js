(() => {
  "use strict";

  const storageKey = "screenplay-studio.theme";
  const root = document.documentElement;
  let selected = "light";

  try {
    if (localStorage.getItem(storageKey) === "dark") selected = "dark";
  } catch {
    // Switching still works for the open page if storage is unavailable.
  }

  function apply(mode) {
    selected = mode;
    root.dataset.theme = mode;
    const dark = mode === "dark";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#181e1a" : "#f2f3ed");
    for (const button of document.querySelectorAll("[data-theme-choice]")) {
      button.setAttribute("aria-pressed", String(button.dataset.themeChoice === mode));
    }
  }

  apply(selected);

  document.addEventListener("DOMContentLoaded", () => {
    apply(selected);
    for (const button of document.querySelectorAll("[data-theme-choice]")) {
      button.addEventListener("click", () => {
        const mode = button.dataset.themeChoice;
        apply(mode);
        try {
          localStorage.setItem(storageKey, mode);
        } catch {
          // Keep the chosen appearance for this page.
        }
      });
    }
  }, { once: true });

  window.addEventListener("storage", (event) => {
    if (event.key === storageKey) apply(event.newValue === "dark" ? "dark" : "light");
  });
})();

