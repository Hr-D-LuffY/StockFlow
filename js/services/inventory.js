SF.Services.Inventory = (() => {
  const { db, ok, fail, toNum, changeStock, nowISO } = SF.Services.core;
  const S = SF.Store;
  const Products = SF.Services.Products;
  const log = (t, d) => SF.Services.Activity.log(t, d);

  const Inventory = {
    status(p) {
      if (p.stock <= 0) return "out";
      if (p.stock <= p.lowStockThreshold) return "low";
      return "in";
    },

    adjust(productId, type, qtyRaw, reason) {
      const p = Products.get(productId);
      if (!p) return fail("Product not found.");
      if (!["increase", "decrease"].includes(type))
        return fail("Invalid adjustment type.");
      const qty = toNum(qtyRaw);
      if (!Number.isInteger(qty) || qty < 1 || qty > 1e6)
        return fail("Invalid quantity.", {
          quantity: "Quantity must be a whole number of at least 1.",
        });
      if (type === "decrease" && qty > p.stock)
        return fail("Not enough stock.", {
          quantity: `Cannot remove ${qty}; only ${p.stock} in stock.`,
        });
      const why =
        String(reason || "")
          .trim()
          .slice(0, 120) || "Manual adjustment";
      const before = p.stock;
      try {
        changeStock(p, type === "increase" ? qty : -qty, why, "manual");
      } catch (e) {
        return fail(e.message);
      }
      log(
        "inventory.adjusted",
        `Stock ${type}d for ${p.name} (${p.sku}): ${before} → ${p.stock} (${why}).`,
      );
      S.save();
      return ok(p);
    },

    setThreshold(productId, raw) {
      const p = Products.get(productId);
      if (!p) return fail("Product not found.");
      const v = toNum(raw);
      if (!Number.isInteger(v) || v < 0 || v > 1e6)
        return fail("Invalid threshold.", {
          threshold: "Threshold must be a whole number ≥ 0.",
        });
      if (v === p.lowStockThreshold) return ok(p, { changed: false });
      const old = p.lowStockThreshold;
      p.lowStockThreshold = v;
      p.updatedAt = nowISO();
      log(
        "inventory.threshold",
        `Low-stock threshold for ${p.name} (${p.sku}) changed: ${old} → ${v}.`,
      );
      S.save();
      return ok(p, { changed: true });
    },

    history: (productId = null) =>
      db().stockHistory.filter((h) => !productId || h.productId === productId),
    lowStock: () =>
      db()
        .products.filter((p) => Inventory.status(p) !== "in")
        .sort((a, b) => a.stock - b.stock),
  };
  return Inventory;
})();
