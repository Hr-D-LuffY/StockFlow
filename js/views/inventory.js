window.SF = window.SF || {};
SF.Views = SF.Views || {};

SF.Views.inventory = (() => {
  const { esc, date, debounce } = SF.Utils;
  const UI = SF.UI;
  const P = SF.Services.Products;
  const Inv = SF.Services.Inventory;
  const state = { q: "", filter: "all", historyProduct: "all" };
  const SOURCE = {
    manual: "Manual",
    order: "Order",
    cancel: "Cancellation",
    initial: "Initial",
  };
  let root;

  function render(el) {
    root = el;
    const low = Inv.lowStock();
    const alert = low.length
      ? `<div class="alert warn"><strong>⚠️ ${low.length} product(s) need restocking:</strong> ${low
          .map(
            (p) =>
              `${esc(p.name)} (${p.stock === 0 ? "out of stock" : p.stock + " left"})`,
          )
          .join(", ")}</div>`
      : `<div class="alert ok">✅ All products are above their low-stock thresholds.</div>`;
    root.innerHTML = `
      <div class="page-head"><div><h2>Inventory</h2><p class="muted">Monitor stock levels and adjust quantities.</p></div></div>
      ${alert}
      <div class="toolbar">
        <input type="search" id="q" placeholder="Search products…" value="${esc(state.q)}" aria-label="Search inventory" />
        <select id="filter" aria-label="Filter by stock status">
          ${[
            ["all", "All stock levels"],
            ["in", "In stock"],
            ["low", "Low stock"],
            ["out", "Out of stock"],
          ]
            .map(
              ([v, l]) =>
                `<option value="${v}" ${state.filter === v ? "selected" : ""}>${l}</option>`,
            )
            .join("")}
        </select>
      </div>
      <div id="stockArea"></div>
      <section class="panel" style="margin-top:1.25rem">
        <div class="panel-head"><h3>Stock adjustment history</h3>
          <select id="histProduct" style="max-width:260px" aria-label="Filter history by product">
            <option value="all">All products</option>
            ${P.list()
              .map(
                (p) =>
                  `<option value="${p.id}" ${state.historyProduct === p.id ? "selected" : ""}>${esc(p.name)}</option>`,
              )
              .join("")}
          </select></div>
        <div id="historyArea"></div>
      </section>`;
    root.querySelector("#q").addEventListener(
      "input",
      debounce((e) => {
        state.q = e.target.value;
        drawStock();
      }, 200),
    );
    root.querySelector("#filter").onchange = (e) => {
      state.filter = e.target.value;
      drawStock();
    };
    root.querySelector("#histProduct").onchange = (e) => {
      state.historyProduct = e.target.value;
      drawHistory();
    };
    root.querySelector("#stockArea").addEventListener("click", onClick);
    drawStock();
    drawHistory();
  }

  function drawStock() {
    const area = root.querySelector("#stockArea");
    if (!P.list().length) {
      area.innerHTML = UI.empty(
        "🗃️",
        "No products",
        "Add products first on the Products page.",
      );
      return;
    }
    const q = state.q.trim().toLowerCase();
    const list = P.list().filter(
      (p) =>
        (state.filter === "all" || Inv.status(p) === state.filter) &&
        (!q ||
          [p.name, p.sku, p.category].some((v) => v.toLowerCase().includes(q))),
    );
    if (!list.length) {
      area.innerHTML = UI.empty(
        "🔍",
        "No matching products",
        "Try a different search or filter.",
      );
      return;
    }
    area.innerHTML = `<div class="table-wrap"><table>
      <thead><tr><th>Product</th><th>SKU</th><th class="num">Stock</th><th class="num">Threshold</th><th>Status</th><th>Actions</th></tr></thead>
      <tbody>${list
        .map(
          (p) => `<tr>
        <td>${esc(p.name)}</td><td>${esc(p.sku)}</td><td class="num"><strong>${p.stock}</strong></td>
        <td class="num">${p.lowStockThreshold}</td><td>${UI.stockBadge(Inv.status(p))}</td>
        <td><button class="btn small" data-action="adjust" data-id="${p.id}">± Adjust</button>
            <button class="btn small" data-action="threshold" data-id="${p.id}">Threshold</button></td>
      </tr>`,
        )
        .join("")}</tbody></table></div>`;
  }

  function drawHistory() {
    const area = root.querySelector("#historyArea");
    const list = Inv.history(
      state.historyProduct === "all" ? null : state.historyProduct,
    ).slice(0, 100);
    if (!list.length) {
      area.innerHTML = UI.empty(
        "📜",
        "No stock movements yet",
        "Adjustments and order activity will be listed here.",
      );
      return;
    }
    area.innerHTML = `<div class="table-wrap"><table>
      <thead><tr><th>Date</th><th>Product</th><th>Change</th><th class="num">Before → After</th><th>Reason</th><th>Source</th></tr></thead>
      <tbody>${list
        .map(
          (h) => `<tr>
        <td>${esc(date(h.timestamp))}</td><td>${esc(h.productName)}</td>
        <td><span class="badge ${h.type === "increase" ? "b-ok" : "b-danger"}">${h.type === "increase" ? "+" : "−"}${h.quantity}</span></td>
        <td class="num">${h.before} → ${h.after}</td><td class="wrap">${esc(h.reason)}</td><td>${esc(SOURCE[h.source] || h.source)}</td>
      </tr>`,
        )
        .join("")}</tbody></table></div>`;
  }

  function onClick(e) {
    const b = e.target.closest("[data-action]");
    if (!b) return;
    const p = P.get(b.dataset.id);
    if (!p) return;
    b.dataset.action === "adjust" ? openAdjust(p) : openThreshold(p);
  }

  function openAdjust(p) {
    const body = UI.openModal(
      `Adjust stock – ${p.name}`,
      `
      <form id="adjForm" novalidate>
        <p class="muted">Current stock: <strong>${p.stock}</strong></p>
        <div class="grid2" style="margin-top:.75rem">
          <label>Action<select name="type"><option value="increase">Increase stock</option><option value="decrease">Decrease stock</option></select></label>
          <label>Quantity<input name="quantity" type="number" min="1" step="1" value="1" /><small class="err" data-for="quantity"></small></label>
        </div>
        <label style="margin-top:.75rem">Reason (optional)<input name="reason" maxlength="120" placeholder="e.g. Supplier delivery, damaged goods" /></label>
        <p class="muted" style="margin-top:.75rem">New stock: <strong id="preview">${p.stock + 1}</strong></p>
        <div class="actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Apply</button></div>
      </form>`,
    );
    const form = body.querySelector("#adjForm");
    const updatePreview = () => {
      const q = parseInt(form.quantity.value, 10);
      body.querySelector("#preview").textContent =
        Number.isInteger(q) && q > 0
          ? form.type.value === "increase"
            ? p.stock + q
            : p.stock - q
          : "—";
    };
    form.addEventListener("input", updatePreview);
    form.onsubmit = (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(form));
      const r = Inv.adjust(p.id, d.type, d.quantity, d.reason);
      if (!r.ok) {
        UI.showErrors(form, r.errors);
        if (!Object.keys(r.errors).length) UI.toast(r.message, "error");
        return;
      }
      UI.closeModal();
      UI.toast(`Stock updated: ${p.name} now has ${r.data.stock}.`, "success");
      render(root);
    };
  }

  function openThreshold(p) {
    const body = UI.openModal(
      `Low-stock threshold – ${p.name}`,
      `
      <form id="thForm" novalidate>
        <p class="muted">Product is flagged "Low stock" when stock is at or below this number.</p>
        <label style="margin-top:.75rem">Threshold<input name="threshold" type="number" min="0" step="1" value="${p.lowStockThreshold}" /><small class="err" data-for="threshold"></small></label>
        <div class="actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save</button></div>
      </form>`,
    );
    const form = body.querySelector("#thForm");
    form.onsubmit = (e) => {
      e.preventDefault();
      const r = Inv.setThreshold(p.id, form.threshold.value);
      if (!r.ok) {
        UI.showErrors(form, r.errors);
        return;
      }
      UI.closeModal();
      UI.toast(
        r.changed === false ? "No changes." : "Threshold updated.",
        "success",
      );
      render(root);
    };
  }
  return { render };
})();
