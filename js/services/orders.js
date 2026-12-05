SF.Services.Orders = (() => {
  const { db, nowISO, ok, fail, toNum, round2, changeStock } = SF.Services.core;
  const S = SF.Store;
  const Products = SF.Services.Products;
  const log = (t, d) => SF.Services.Activity.log(t, d);
  const money = SF.Utils.money;

  const STATUSES = ["Pending", "Processing", "Completed", "Cancelled"];
  // Completed and Cancelled are final. Completed can never go back to Pending.
  const TRANSITIONS = {
    Pending: ["Processing", "Completed", "Cancelled"],
    Processing: ["Pending", "Completed", "Cancelled"],
    Completed: [],
    Cancelled: [],
  };

  const Orders = {
    STATUSES,
    list: () => db().orders,
    get: (id) => db().orders.find((o) => o.id === id),
    allowedTransitions: (status) => TRANSITIONS[status] || [],
    canCancel: (o) =>
      o.status !== "Cancelled" && o.status !== "Completed" && !o.stockRestored,

    create(customer, lines) {
      const errors = {};
      const name = String(customer.name || "").trim();
      const email = String(customer.email || "").trim();
      if (name.length < 2 || name.length > 80)
        errors.customerName = "Customer name is required (2–80 characters).";
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        errors.customerEmail = "Enter a valid email address.";

      // Merge duplicate product lines so stock is checked against the combined quantity
      const merged = new Map();
      const itemErrors = [];
      for (const l of lines) {
        if (!l.productId) continue;
        const q = toNum(l.quantity);
        if (!Number.isInteger(q) || q < 1) {
          itemErrors.push(
            "Every item needs a whole-number quantity of at least 1.",
          );
          continue;
        }
        merged.set(l.productId, (merged.get(l.productId) || 0) + q);
      }
      if (!merged.size && !itemErrors.length)
        itemErrors.push("Add at least one product.");

      const items = [];
      for (const [pid, qty] of merged) {
        const p = Products.get(pid);
        if (!p) {
          itemErrors.push("A selected product no longer exists.");
          continue;
        }
        if (qty > p.stock) {
          itemErrors.push(
            `Insufficient stock for ${p.name}: requested ${qty}, available ${p.stock}.`,
          );
          continue;
        }
        items.push({
          productId: p.id,
          name: p.name,
          sku: p.sku,
          price: p.price,
          quantity: qty,
        });
      }
      if (itemErrors.length) errors.items = [...new Set(itemErrors)].join(" ");
      if (Object.keys(errors).length)
        return fail("Order could not be created.", errors);

      // All checks passed -> deduct stock (all-or-nothing)
      const t = nowISO();
      const order = {
        id: S.nextId("order"),
        customerName: name,
        customerEmail: email,
        items,
        total: round2(items.reduce((s, i) => s + i.price * i.quantity, 0)),
        status: "Pending",
        stockRestored: false,
        createdAt: t,
        updatedAt: t,
        history: [{ status: "Pending", timestamp: t }],
      };
      items.forEach((i) =>
        changeStock(
          Products.get(i.productId),
          -i.quantity,
          `Order ${order.id}`,
          "order",
        ),
      );
      db().orders.unshift(order);
      log(
        "order.created",
        `Order ${order.id} created for ${name}: ${items.length} item(s), total ${money(order.total)}.`,
      );
      S.save();
      return ok(order);
    },

    updateStatus(id, newStatus) {
      const o = Orders.get(id);
      if (!o) return fail("Order not found.");
      if (!STATUSES.includes(newStatus)) return fail("Invalid status.");
      if (newStatus === o.status) return fail(`Order is already ${o.status}.`);
      if (newStatus === "Cancelled") return Orders.cancel(id); // single code path for stock restore
      if (o.status === "Completed" && newStatus === "Pending")
        return fail("A completed order cannot be moved back to Pending.");
      if (!TRANSITIONS[o.status].includes(newStatus))
        return fail(
          `An order that is ${o.status} cannot be changed to ${newStatus}.`,
        );
      const old = o.status,
        t = nowISO();
      o.status = newStatus;
      o.updatedAt = t;
      o.history.push({ status: newStatus, timestamp: t });
      log(
        "order.status",
        `Order ${o.id} status changed: ${old} → ${newStatus}.`,
      );
      S.save();
      return ok(o);
    },

    cancel(id) {
      const o = Orders.get(id);
      if (!o) return fail("Order not found.");
      // Idempotency guard: never restore stock twice
      if (o.status === "Cancelled" || o.stockRestored)
        return fail(
          "This order is already cancelled. Stock was already restored.",
        );
      if (o.status === "Completed")
        return fail("Completed orders cannot be cancelled.");
      o.items.forEach((i) => {
        const p = Products.get(i.productId);
        if (p) changeStock(p, i.quantity, `Order ${o.id} cancelled`, "cancel");
      });
      const t = nowISO();
      o.stockRestored = true;
      o.status = "Cancelled";
      o.updatedAt = t;
      o.history.push({ status: "Cancelled", timestamp: t });
      log(
        "order.cancelled",
        `Order ${o.id} cancelled; stock restored for ${o.items.length} item(s).`,
      );
      S.save();
      return ok(o);
    },
  };
  return Orders;
})();
