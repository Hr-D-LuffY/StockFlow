window.SF = window.SF || {};
SF.Views = SF.Views || {};

SF.Views.dashboard = (() => {
  const { esc, money, date } = SF.Utils;
  const UI = SF.UI;

  const card = (icon, label, value, sub = "") =>
    `<div class="card"><div class="label">${icon} ${label}</div><div class="value">${value}</div><div class="sub">${sub}&nbsp;</div></div>`;

  function render(root) {
    const s = SF.Services.Stats.summary();
    root.innerHTML = `
      <div class="page-head"><div><h2>Dashboard</h2><p class="muted">Live overview calculated from your data.</p></div></div>
      <div class="cards">
        ${card("🏷️", "Total products", s.totalProducts)}
        ${card("🧾", "Total orders", s.totalOrders, `${s.openOrders} open · ${s.cancelledOrders} cancelled`)}
        ${card("💰", "Total revenue", money(s.revenue), "Completed orders only")}
        ${card("⚠️", "Low-stock products", s.lowStock.length, s.lowStock.length ? "Needs attention" : "All healthy")}
      </div>
      <div class="grid-2">
        <section class="panel"><div class="panel-head"><h3>⚠️ Low-stock products</h3><a href="#/inventory">Manage</a></div>
          ${
            s.lowStock.length
              ? `<div class="table-wrap"><table><thead><tr><th>Product</th><th class="num">Stock</th><th>Status</th></tr></thead><tbody>
            ${s.lowStock
              .slice(0, 6)
              .map(
                (
                  p,
                ) => `<tr><td>${esc(p.name)}</td><td class="num">${p.stock} / ${p.lowStockThreshold}</td>
            <td>${UI.stockBadge(SF.Services.Inventory.status(p))}</td></tr>`,
              )
              .join("")}</tbody></table></div>`
              : UI.empty(
                  "✅",
                  "Nothing to restock",
                  "All products are above their thresholds.",
                )
          }
        </section>
        <section class="panel"><div class="panel-head"><h3>🏆 Top-selling products</h3></div>
          ${
            s.topSelling.length
              ? `<div class="table-wrap"><table><thead><tr><th>Product</th><th class="num">Units</th><th class="num">Revenue</th></tr></thead><tbody>
            ${s.topSelling.map((t) => `<tr><td>${esc(t.name)}</td><td class="num">${t.units}</td><td class="num">${money(t.revenue)}</td></tr>`).join("")}</tbody></table></div>`
              : UI.empty(
                  "📉",
                  "No sales yet",
                  "Create an order to see top sellers.",
                )
          }
        </section>
      </div>
      <section class="panel"><div class="panel-head"><h3>Recent orders</h3><a href="#/orders">View all</a></div>
        ${
          s.recentOrders.length
            ? `<div class="table-wrap"><table><thead><tr><th>Order</th><th>Customer</th><th class="num">Total</th><th>Status</th><th>Date</th></tr></thead><tbody>
          ${s.recentOrders
            .map(
              (
                o,
              ) => `<tr><td>${esc(o.id)}</td><td>${esc(o.customerName)}</td><td class="num">${money(o.total)}</td>
          <td>${UI.orderBadge(o.status)}</td><td>${esc(date(o.createdAt))}</td></tr>`,
            )
            .join("")}</tbody></table></div>`
            : UI.empty("🧾", "No orders yet", "New orders will appear here.")
        }
      </section>`;
  }
  return { render };
})();
