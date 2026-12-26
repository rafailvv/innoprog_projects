// Read the cabinet setting before first paint. Only app.innoprog.ru writes it.
(() => {
  const root = document.documentElement;
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  function cabinetPreference() {
    try {
      return document.cookie.match(/(?:^|;\s*)innoprog_appearance=(light|dark|system)(?:;|$)/)?.[1];
    } catch { return undefined; }
  }

  function restore() {
    const preference = cabinetPreference() || "system";
    const theme = preference === "system" ? (media.matches ? "dark" : "light") : preference;
    if (root.dataset.theme === theme && root.dataset.appearance === preference) return;
    root.dataset.appearance = preference;
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
    const bar = document.querySelector('meta[name="theme-color"]');
    if (bar) bar.content = theme === "dark" ? "#15141e" : "#f6f7fb";
    window.dispatchEvent(new Event("innoprog:appearance"));
  }

  restore();
  if (media.addEventListener) media.addEventListener("change", restore);
  else media.addListener(restore);
  window.addEventListener("pageshow", restore);
  window.addEventListener("focus", restore);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) restore();
  });
  window.cookieStore?.addEventListener("change", event => {
    if ([...event.changed, ...event.deleted].some(item => item.name === "innoprog_appearance")) restore();
  });
})();
