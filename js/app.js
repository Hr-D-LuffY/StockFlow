(function () {
  const $ = (s) => document.querySelector(s);
  const UI = SF.UI;
  const routes = {
    dashboard: "Dashboard",
    products: "Products",
    inventory: "Inventory",
    orders: "Orders",
    activity: "Activity Log",
  };
  const view = $("#view");
  let renderToken = 0; // lets us ignore a render if the user already navigated elsewhere

  const current = () => {
    const r = location.hash.replace("#/", "");
    return routes[r] ? r : "dashboard";
  };

  function closeSidebar() {
    $("#sidebar").classList.remove("open");
    $("#backdrop").classList.remove("show");
  }

  function render() {
    const r = current();
    $("#pageTitle").textContent = routes[r];
    document.title = `${routes[r]} · StockFlow`;
    document
      .querySelectorAll("#nav a")
      .forEach((a) => a.classList.toggle("active", a.dataset.route === r));
    closeSidebar();

    const v = SF.Views && SF.Views[r];
    if (!v) {
      view.innerHTML = UI.empty(
        "🚧",
        "Coming soon",
        "This module is not built yet.",
      );
      return;
    }

    const token = ++renderToken;
    view.innerHTML = UI.loading(`Loading ${routes[r]}…`); // loading state on every page change
    setTimeout(() => {
      if (token !== renderToken) return; // user navigated away meanwhile
      try {
        v.render(view);
      } catch (err) {
        console.error(err);
        view.innerHTML = UI.empty("⚠️", "Something went wrong", err.message);
        UI.toast(err.message, "error");
      }
      view.focus({ preventScroll: true });
    }, 300);
  }

  // Theme (dark mode bonus)
  function setTheme(t) {
    document.documentElement.setAttribute("data-theme", t);
    $("#themeBtn").textContent = t === "dark" ? "☀️" : "🌙";
    try {
      localStorage.setItem("stockflow_theme", t);
    } catch (_) {}
  }
  function initTheme() {
    let t = null;
    try {
      t = localStorage.getItem("stockflow_theme");
    } catch (_) {}
    if (!t)
      t = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    setTheme(t);
    $("#themeBtn").onclick = () =>
      setTheme(
        document.documentElement.getAttribute("data-theme") === "dark"
          ? "light"
          : "dark",
      );
  }

  function init() {
    initTheme();

    // Global safety net: any uncaught error becomes a visible error message
    window.addEventListener("error", (e) => {
      if (e.message) UI.toast("Unexpected error: " + e.message, "error", 6000);
    });
    window.addEventListener("unhandledrejection", (e) => {
      UI.toast(
        "Unexpected error: " +
          ((e.reason && e.reason.message) || "Something failed."),
        "error",
        6000,
      );
    });

    $("#menuBtn").onclick = () => {
      $("#sidebar").classList.add("open");
      $("#backdrop").classList.add("show");
    };
    $("#backdrop").onclick = closeSidebar;
    $("#resetBtn").onclick = async () => {
      const yes = await UI.confirm({
        title: "Reset all data?",
        message:
          "This deletes everything you created and restores the demo data.",
        confirmText: "Reset",
      });
      if (!yes) return;
      SF.Store.reset();
      UI.toast("Demo data restored.", "success");
      render();
    };

    view.innerHTML = UI.loading("Loading StockFlow…");
    SF.Store.load();
    if (SF.Store.wasRecovered())
      UI.toast("Saved data was corrupted and has been reset.", "error");
    if (!location.hash) location.hash = "#/dashboard";
    window.addEventListener("hashchange", render);
    render();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
