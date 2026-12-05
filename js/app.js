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
    try {
      v.render(view);
    } catch (err) {
      console.error(err);
      view.innerHTML = UI.empty("⚠️", "Something went wrong", err.message);
      UI.toast(err.message, "error");
    }
    view.focus({ preventScroll: true });
  }

  // Theme 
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
    setTimeout(render, 350); // brief loading state
  }

  document.addEventListener("DOMContentLoaded", init);
})();
