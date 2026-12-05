window.SF = window.SF || {};
SF.Views = SF.Views || {};

SF.Views.products = (() => {
  const { esc, money, debounce, toCSV, parseCSV, download } = SF.Utils;
  const UI = SF.UI;
  const P = SF.Services.Products;
  const state = { q: "", category: "all", sort: "name-asc" };
  let root;

  const SORTS = [
    ["name-asc", "Name (A–Z)"],
    ["name-desc", "Name (Z–A)"],
    ["price-asc", "Price (low → high)"],
    ["price-desc", "Price (high → low)"],
    ["stock-asc", "Stock (low → high)"],
    ["stock-desc", "Stock (high → low)"],
  ];

  function filtered() {
    let list = P.list().slice();
    const q = state.q.trim().toLowerCase();
    if (q)
      list = list.filter((p) =>
        [p.name, p.sku, p.id, p.category].some((v) =>
          v.toLowerCase().includes(q),
        ),
      );
    if (state.category !== "all")
      list = list.filter((p) => p.category === state.category);
    const [key, dir] = state.sort.split("-");
    const m = dir === "asc" ? 1 : -1;
    list.sort((a, b) =>
      key === "name" ? a.name.localeCompare(b.name) * m : (a[key] - b[key]) * m,
    );
    return list;
  }

  function render(el) {
    root = el;
    const cats = P.categories();
    if (state.category !== "all" && !cats.includes(state.category))
      state.category = "all";
    root.innerHTML = `
      <div class="page-head">
        <div><h2>Products</h2><p class="muted">Add, edit and organise your catalogue.</p></div>
        <div class="btn-row">
          <button class="btn" id="exportBtn">⬇ Export CSV</button>
          <label class="btn" for="importFile" style="flex-direction:row">⬆ Import CSV</label>
          <input type="file" id="importFile" accept=".csv,text/csv" hidden />
          <button class="btn primary" id="addBtn">+ Add product</button>
        </div>
      </div>
      <div class="toolbar">
        <input type="search" id="q" placeholder="Search name, SKU, ID, category…" value="${esc(state.q)}" aria-label="Search products" />
        <select id="cat" aria-label="Filter by category">
          <option value="all">All categories</option>
          ${cats.map((c) => `<option value="${esc(c)}" ${state.category === c ? "selected" : ""}>${esc(c)}</option>`).join("")}
        </select>
        <select id="sort" aria-label="Sort products">
          ${SORTS.map(([v, l]) => `<option value="${v}" ${state.sort === v ? "selected" : ""}>${l}</option>`).join("")}
        </select>
      </div>
      <div id="tableArea"></div>`;
    root.querySelector("#q").addEventListener(
      "input",
      debounce((e) => {
        state.q = e.target.value;
        renderTable();
      }, 200),
    );
    root.querySelector("#cat").onchange = (e) => {
      state.category = e.target.value;
      renderTable();
    };
    root.querySelector("#sort").onchange = (e) => {
      state.sort = e.target.value;
      renderTable();
    };
    root.querySelector("#addBtn").onclick = () => openForm();
    root.querySelector("#exportBtn").onclick = exportCSV;
    root.querySelector("#importFile").onchange = importCSV;
    root.querySelector("#tableArea").addEventListener("click", onTableClick);
    renderTable();
  }

  function renderTable() {
    const area = root.querySelector("#tableArea");
    if (!P.list().length) {
      area.innerHTML = UI.empty(
        "🏷️",
        "No products yet",
        "Add your first product to get started.",
        '<button class="btn primary" data-action="add">+ Add product</button>',
      );
      return;
    }
    const list = filtered();
    if (!list.length) {
      area.innerHTML = UI.empty(
        "🔍",
        "No matching products",
        "Try a different search or filter.",
      );
      return;
    }
    area.innerHTML = `<div class="table-wrap"><table>
      <thead><tr><th>ID</th><th>Name</th><th>SKU</th><th>Category</th><th class="num">Price</th>
      <th class="num">Stock</th><th class="num">Threshold</th><th>Actions</th></tr></thead>
      <tbody>${list
        .map(
          (p) => `<tr>
        <td>${esc(p.id)}</td><td>${esc(p.name)}</td><td>${esc(p.sku)}</td><td>${esc(p.category)}</td>
        <td class="num">${money(p.price)}</td>
        <td class="num">${p.stock} ${p.stock === 0 ? '<span class="badge b-danger">Out</span>' : p.stock <= p.lowStockThreshold ? '<span class="badge b-warn">Low</span>' : ""}</td>
        <td class="num">${p.lowStockThreshold}</td>
        <td><button class="btn small" data-action="edit" data-id="${p.id}">Edit</button>
            <button class="btn small danger" data-action="delete" data-id="${p.id}">Delete</button></td>
      </tr>`,
        )
        .join("")}</tbody></table></div>
      <p class="muted" style="margin-top:.5rem">${list.length} of ${P.list().length} products</p>`;
  }

  async function onTableClick(e) {
    const b = e.target.closest("[data-action]");
    if (!b) return;
    if (b.dataset.action === "add") return openForm();
    const p = P.get(b.dataset.id);
    if (!p) return;
    if (b.dataset.action === "edit") return openForm(p);
    if (b.dataset.action === "delete") {
      const yes = await UI.confirm({
        title: "Delete product?",
        message: `"${p.name}" will be permanently removed.`,
        confirmText: "Delete",
      });
      if (!yes) return;
      const r = P.remove(p.id);
      if (!r.ok) return UI.toast(r.message, "error", 6000);
      UI.toast("Product deleted.", "success");
      render(root);
    }
  }

  function openForm(p) {
    const editing = !!p;
    const body = UI.openModal(
      editing ? "Edit product" : "Add product",
      `
      <form id="pForm" novalidate>
        <div class="grid2">
          <label>Name<input name="name" maxlength="80" value="${esc(p?.name)}" required /><small class="err" data-for="name"></small></label>
          <label>SKU<input name="sku" maxlength="30" value="${esc(p?.sku)}" required /><small class="err" data-for="sku"></small></label>
          <label>Category<input name="category" list="catList" maxlength="40" value="${esc(p?.category)}" required />
            <datalist id="catList">${P.categories()
              .map((c) => `<option value="${esc(c)}">`)
              .join("")}</datalist>
            <small class="err" data-for="category"></small></label>
          <label>Price (USD)<input name="price" type="number" step="0.01" min="0.01" value="${p ? p.price : ""}" required /><small class="err" data-for="price"></small></label>
          <label>Stock quantity<input name="stock" type="number" step="1" min="0" value="${p ? p.stock : 0}" ${editing ? "disabled" : ""} />
            <small class="hint">${editing ? "Change stock on the Inventory page." : ""}</small><small class="err" data-for="stock"></small></label>
          <label>Low-stock threshold<input name="lowStockThreshold" type="number" step="1" min="0" value="${p ? p.lowStockThreshold : 10}" required /><small class="err" data-for="lowStockThreshold"></small></label>
        </div>
        <div class="actions">
          <button type="button" class="btn" data-close>Cancel</button>
          <button class="btn primary">${editing ? "Save changes" : "Add product"}</button>
        </div>
      </form>`,
    );
    const form = body.querySelector("#pForm");
    form.onsubmit = (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(form));
      let r;
      try {
        r = editing ? P.update(p.id, data) : P.add(data);
      } catch (err) {
        return UI.toast(err.message, "error");
      }
      if (!r.ok) {
        UI.showErrors(form, r.errors);
        return;
      }
      UI.closeModal();
      UI.toast(
        editing
          ? r.changed === false
            ? "No changes to save."
            : "Product updated."
          : "Product added.",
        "success",
      );
      render(root);
    };
    form.elements.name.focus();
  }

  function exportCSV() {
    const rows = [
      ["id", "name", "sku", "category", "price", "stock", "lowStockThreshold"],
    ];
    P.list().forEach((p) =>
      rows.push([
        p.id,
        p.name,
        p.sku,
        p.category,
        p.price,
        p.stock,
        p.lowStockThreshold,
      ]),
    );
    download("stockflow-products.csv", toCSV(rows));
    UI.toast("Products exported.", "success");
  }

  function importCSV(e) {
    const file = e.target.files[0];
    if (!file) return;
    UI.toast("Reading file…", "info", 1500);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const r = P.importCSV(
          parseCSV(String(reader.result).replace(/^\ufeff/, "")),
        );
        if (!r.ok) UI.toast(r.message, "error", 6000);
        else {
          UI.toast(
            `Imported ${r.data.added} product(s). ${r.data.skipped.length} skipped.`,
            r.data.added ? "success" : "error",
          );
          if (r.data.skipped.length)
            console.warn("Skipped CSV rows:\n" + r.data.skipped.join("\n"));
          if (r.data.skipped.length)
            UI.openModal(
              "Skipped rows",
              `<ul>${r.data.skipped.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>`,
            );
          render(root);
        }
      } catch (err) {
        UI.toast("Could not read CSV: " + err.message, "error");
      }
      e.target.value = "";
    };
    reader.onerror = () => UI.toast("Could not read the file.", "error");
    reader.readAsText(file);
  }

  return { render };
})();
