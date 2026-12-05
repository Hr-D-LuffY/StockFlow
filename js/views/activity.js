window.SF = window.SF || {};
SF.Views = SF.Views || {};

SF.Views.activity = (() => {
  const { esc, date, debounce } = SF.Utils;
  const UI = SF.UI;
  const state = { q: "", group: "all" };
  const ICONS = { product: "🏷️", inventory: "🗃️", order: "🧾", system: "⚙️" };
  let root;

  function render(el) {
    root = el;
    root.innerHTML = `
      <div class="page-head"><div><h2>Activity Log</h2><p class="muted">Every important action, newest first.</p></div></div>
      <div class="toolbar">
        <input type="search" id="q" placeholder="Search activity…" value="${esc(state.q)}" aria-label="Search activity" />
        <select id="group" aria-label="Filter by type">
          ${[
            ["all", "All activity"],
            ["product", "Products"],
            ["inventory", "Inventory"],
            ["order", "Orders"],
            ["system", "System"],
          ]
            .map(
              ([v, l]) =>
                `<option value="${v}" ${state.group === v ? "selected" : ""}>${l}</option>`,
            )
            .join("")}
        </select>
      </div>
      <div class="panel" id="logArea"></div>`;
    root.querySelector("#q").addEventListener(
      "input",
      debounce((e) => {
        state.q = e.target.value;
        draw();
      }, 200),
    );
    root.querySelector("#group").onchange = (e) => {
      state.group = e.target.value;
      draw();
    };
    draw();
  }

  function draw() {
    const q = state.q.trim().toLowerCase();
    const list = SF.Services.Activity.list().filter(
      (a) =>
        (state.group === "all" || a.type.startsWith(state.group)) &&
        (!q || a.description.toLowerCase().includes(q)),
    );
    const area = root.querySelector("#logArea");
    if (!list.length) {
      area.innerHTML = UI.empty(
        "🕘",
        "No activity found",
        "Actions you take will appear here.",
      );
      return;
    }
    area.innerHTML = `<ul class="log-list">${list
      .slice(0, 200)
      .map(
        (a) => `
      <li><span>${ICONS[a.type.split(".")[0]] || "•"}</span>
        <div><div>${esc(a.description)}</div><div class="time">${esc(date(a.timestamp))} · ${esc(a.type)}</div></div></li>`,
      )
      .join("")}</ul>`;
  }
  return { render };
})();
