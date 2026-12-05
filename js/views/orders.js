window.SF = window.SF || {};
SF.Views = SF.Views || {};

SF.Views.orders = (() => {
  const { esc, money, date, debounce, toCSV, download } = SF.Utils;
  const UI = SF.UI;
  const P = SF.Services.Products;
  const O = SF.Services.Orders;
  const state = { q: "", status: "all", sort: "date-desc" };
  let root;

  function filtered() {
    const q = state.q.trim().toLowerCase();
    let list = O.list().filter(
      (o) =>
        (state.status === "all" || o.status === state.status) &&
        (!q ||
          [o.id, o.customerName, o.customerEmail].some((v) =>
            (v || "").toLowerCase().includes(q),
          )),
    );
    const m = state.sort.endsWith("asc") ? 1 : -1;
    list = list
      .slice()
      .sort((a, b) =>
        state.sort.startsWith("total")
          ? (a.total - b.total) * m
          : (new Date(a.createdAt) - new Date(b.createdAt)) * m,
      );
    return list;
  }

  function render(el) {
    root = el;
    root.innerHTML = `
      <div class="page-head">
        <div><h2>Orders</h2><p class="muted">Create and manage customer orders.</p></div>
        <div class="btn-row"><button class="btn" id="exportBtn">⬇ Export CSV</button>
        <button class="btn primary" id="newBtn">+ New order</button></div>
      </div>
      <div class="toolbar">
        <input type="search" id="q" placeholder="Search order ID, customer, email…" value="${esc(state.q)}" aria-label="Search orders" />
        <select id="status" aria-label="Filter by status"><option value="all">All statuses</option>
          ${O.STATUSES.map((s) => `<option ${state.status === s ? "selected" : ""}>${s}</option>`).join("")}</select>
        <select id="sort" aria-label="Sort orders">
          ${[
            ["date-desc", "Newest first"],
            ["date-asc", "Oldest first"],
            ["total-desc", "Total (high → low)"],
            ["total-asc", "Total (low → high)"],
          ]
            .map(
              ([v, l]) =>
                `<option value="${v}" ${state.sort === v ? "selected" : ""}>${l}</option>`,
            )
            .join("")}</select>
      </div>
      <div id="orderArea"></div>`;
    root.querySelector("#q").addEventListener(
      "input",
      debounce((e) => {
        state.q = e.target.value;
        draw();
      }, 200),
    );
    root.querySelector("#status").onchange = (e) => {
      state.status = e.target.value;
      draw();
    };
    root.querySelector("#sort").onchange = (e) => {
      state.sort = e.target.value;
      draw();
    };
    root.querySelector("#newBtn").onclick = openCreate;
    root.querySelector("#exportBtn").onclick = exportCSV;
    root.querySelector("#orderArea").addEventListener("click", (e) => {
      const b = e.target.closest("[data-action]");
      if (!b) return;
      b.dataset.action === "new" ? openCreate() : openDetails(b.dataset.id);
    });
    draw();
  }

  function draw() {
    const area = root.querySelector("#orderArea");
    if (!O.list().length) {
      area.innerHTML = UI.empty(
        "🧾",
        "No orders yet",
        "Create your first order.",
        '<button class="btn primary" data-action="new">+ New order</button>',
      );
      return;
    }
    const list = filtered();
    if (!list.length) {
      area.innerHTML = UI.empty(
        "🔍",
        "No matching orders",
        "Try a different search or status filter.",
      );
      return;
    }
    area.innerHTML = `<div class="table-wrap"><table>
      <thead><tr><th>Order</th><th>Customer</th><th class="num">Items</th><th class="num">Total</th><th>Status</th><th>Date</th><th></th></tr></thead>
      <tbody>${list
        .map(
          (o) => `<tr>
        <td>${esc(o.id)}</td><td>${esc(o.customerName)}</td>
        <td class="num">${o.items.reduce((s, i) => s + i.quantity, 0)}</td><td class="num">${money(o.total)}</td>
        <td>${UI.orderBadge(o.status)}</td><td>${esc(date(o.createdAt))}</td>
        <td><button class="btn small" data-action="view" data-id="${o.id}">View</button></td>
      </tr>`,
        )
        .join("")}</tbody></table></div>
      <p class="muted" style="margin-top:.5rem">${list.length} of ${O.list().length} orders</p>`;
  }

  /* ---------- Create ---------- */
  function openCreate() {
    if (!P.list().some((p) => p.stock > 0))
      return UI.toast(
        "No products are in stock, so an order cannot be created.",
        "error",
      );
    const body = UI.openModal(
      "New order",
      `
      <form id="oForm" novalidate>
        <div class="grid2">
          <label>Customer name<input name="customerName" maxlength="80" /><small class="err" data-for="customerName"></small></label>
          <label>Email (optional)<input name="customerEmail" type="email" maxlength="120" /><small class="err" data-for="customerEmail"></small></label>
        </div>
        <h3 style="margin:1rem 0 .5rem">Items</h3>
        <div id="lines"></div>
        <button type="button" class="btn small" id="addLine">+ Add item</button>
        <div><small class="err" data-for="items"></small></div>
        <div class="order-total">Total: <strong id="orderTotal">$0.00</strong></div>
        <div class="actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Create order</button></div>
      </form>`,
    );
    const form = body.querySelector("#oForm"),
      lines = body.querySelector("#lines");

    const options = () =>
      P.list()
        .map(
          (p) =>
            `<option value="${p.id}" ${p.stock <= 0 ? "disabled" : ""}>${esc(p.name)} (${esc(p.sku)}) – ${money(p.price)} – ${p.stock > 0 ? p.stock + " in stock" : "out of stock"}</option>`,
        )
        .join("");
    const addLine = () => {
      const div = document.createElement("div");
      div.className = "line";
      div.innerHTML = `<select aria-label="Product"><option value="">Select product…</option>${options()}</select>
        <input type="number" min="1" step="1" value="1" aria-label="Quantity" />
        <button type="button" class="icon-btn" data-remove aria-label="Remove item">🗑</button>`;
      lines.appendChild(div);
    };
    const updateTotal = () => {
      let t = 0;
      lines.querySelectorAll(".line").forEach((l) => {
        const p = P.get(l.querySelector("select").value),
          q = parseInt(l.querySelector("input").value, 10);
        if (p && Number.isInteger(q) && q > 0) t += p.price * q;
      });
      body.querySelector("#orderTotal").textContent = money(t);
    };
    addLine();
    body.querySelector("#addLine").onclick = addLine;
    lines.addEventListener("input", updateTotal);
    lines.addEventListener("click", (e) => {
      if (e.target.closest("[data-remove]") && lines.children.length > 1) {
        e.target.closest(".line").remove();
        updateTotal();
      }
    });
    form.onsubmit = (e) => {
      e.preventDefault();
      const payload = [...lines.querySelectorAll(".line")].map((l) => ({
        productId: l.querySelector("select").value,
        quantity: l.querySelector("input").value,
      }));
      let r;
      try {
        r = O.create(
          { name: form.customerName.value, email: form.customerEmail.value },
          payload,
        );
      } catch (err) {
        return UI.toast(err.message, "error");
      }
      if (!r.ok) {
        UI.showErrors(form, r.errors);
        return;
      }
      UI.closeModal();
      UI.toast(`Order ${r.data.id} created. Stock updated.`, "success");
      render(root);
    };
    form.customerName.focus();
  }

  /* ---------- Details ---------- */
  function openDetails(id) {
    const o = O.get(id);
    if (!o) return;
    const next = O.allowedTransitions(o.status).filter(
      (s) => s !== "Cancelled",
    );
    const body = UI.openModal(
      `Order ${o.id}`,
      `
      <div class="kv">
        <div><span>Customer</span>${esc(o.customerName)}</div>
        <div><span>Email</span>${esc(o.customerEmail || "—")}</div>
        <div><span>Status</span>${UI.orderBadge(o.status)}</div>
        <div><span>Created</span>${esc(date(o.createdAt))}</div>
        <div><span>Last updated</span>${esc(date(o.updatedAt))}</div>
      </div>
      <div class="table-wrap"><table>
        <thead><tr><th>Product</th><th>SKU</th><th class="num">Price</th><th class="num">Qty</th><th class="num">Subtotal</th></tr></thead>
        <tbody>${o.items.map((i) => `<tr><td>${esc(i.name)}</td><td>${esc(i.sku)}</td><td class="num">${money(i.price)}</td><td class="num">${i.quantity}</td><td class="num">${money(i.price * i.quantity)}</td></tr>`).join("")}</tbody>
      </table></div>
      <div class="order-total">Total: <strong>${money(o.total)}</strong></div>
      <h3 style="margin:1rem 0 .4rem">Status history</h3>
      <p class="muted">${o.history.map((h) => `${esc(h.status)} (${esc(date(h.timestamp))})`).join(" → ")}</p>
      <div id="orderActions" style="margin-top:1rem">
        ${next.length ? `<label>Change status<select id="newStatus">${next.map((s) => `<option>${s}</option>`).join("")}</select></label>` : `<p class="muted">This order is ${esc(o.status.toLowerCase())} and can no longer be changed.</p>`}
        <div class="actions">
          ${O.canCancel(o) ? '<button class="btn danger" id="cancelOrder">Cancel order</button>' : ""}
          ${next.length ? '<button class="btn primary" id="saveStatus">Update status</button>' : ""}
          <button class="btn" data-close>Close</button>
        </div>
      </div>`,
    );
    const save = body.querySelector("#saveStatus");
    if (save)
      save.onclick = () => {
        const r = O.updateStatus(o.id, body.querySelector("#newStatus").value);
        if (!r.ok) return UI.toast(r.message, "error");
        UI.closeModal();
        UI.toast(`Order ${o.id} is now ${r.data.status}.`, "success");
        render(root);
      };
    const cancel = body.querySelector("#cancelOrder");
    if (cancel)
      cancel.onclick = async () => {
        const yes = await UI.confirm({
          title: "Cancel this order?",
          message: `Order ${o.id} will be cancelled and its stock restored. This cannot be undone.`,
          confirmText: "Cancel order",
        });
        if (!yes) return;
        let r;
        try {
          r = O.cancel(o.id);
        } catch (err) {
          return UI.toast(err.message, "error");
        }
        if (!r.ok) return UI.toast(r.message, "error");
        UI.closeModal();
        UI.toast(`Order ${o.id} cancelled and stock restored.`, "success");
        render(root);
      };
  }

  function exportCSV() {
    const rows = [
      ["orderId", "date", "customer", "email", "items", "total", "status"],
    ];
    O.list().forEach((o) =>
      rows.push([
        o.id,
        o.createdAt,
        o.customerName,
        o.customerEmail,
        o.items.map((i) => `${i.name} x${i.quantity}`).join("; "),
        o.total,
        o.status,
      ]),
    );
    download("stockflow-orders.csv", toCSV(rows));
    UI.toast("Orders exported.", "success");
  }
  return { render };
})();
