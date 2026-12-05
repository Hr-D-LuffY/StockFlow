SF.Services.Products = (() => {
  const { db, nowISO, ok, fail, toNum, round2, recordStock } = SF.Services.core;
  const S = SF.Store;
  const log = (t, d) => SF.Services.Activity.log(t, d);

  const Products = {
    list: () => db().products,
    get: (id) => db().products.find((p) => p.id === id),
    categories: () =>
      [...new Set(db().products.map((p) => p.category))].sort((a, b) =>
        a.localeCompare(b),
      ),

    validate(input, excludeId = null, checkStock = true) {
      const errors = {};
      const name = String(input.name ?? "").trim();
      const sku = String(input.sku ?? "")
        .trim()
        .toUpperCase();
      const category = String(input.category ?? "").trim();
      const price = toNum(input.price);
      const stock = toNum(input.stock);
      const threshold = toNum(input.lowStockThreshold);

      if (name.length < 2 || name.length > 80)
        errors.name = "Name must be 2–80 characters.";
      if (!/^[A-Z0-9][A-Z0-9_-]{1,29}$/.test(sku))
        errors.sku = "SKU: 2–30 characters, letters, numbers, - or _.";
      else if (db().products.some((p) => p.sku === sku && p.id !== excludeId))
        errors.sku = "This SKU already exists.";
      if (!category || category.length > 40)
        errors.category = "Category is required (max 40 characters).";
      if (!Number.isFinite(price) || price <= 0 || price > 1e6)
        errors.price = "Price must be greater than 0.";
      if (checkStock && (!Number.isInteger(stock) || stock < 0 || stock > 1e6))
        errors.stock = "Stock must be a whole number ≥ 0.";
      if (!Number.isInteger(threshold) || threshold < 0 || threshold > 1e6)
        errors.lowStockThreshold = "Threshold must be a whole number ≥ 0.";

      return {
        errors,
        clean: {
          name,
          sku,
          category,
          price: round2(price),
          stock,
          lowStockThreshold: threshold,
        },
      };
    },

    add(input) {
      const { errors, clean } = Products.validate(input);
      if (Object.keys(errors).length)
        return fail("Please fix the highlighted fields.", errors);
      const t = nowISO();
      const p = {
        id: S.nextId("product"),
        ...clean,
        createdAt: t,
        updatedAt: t,
      };
      db().products.push(p);
      if (p.stock > 0)
        recordStock(
          p,
          "increase",
          p.stock,
          0,
          p.stock,
          "Initial stock",
          "initial",
        );
      log(
        "product.created",
        `Product created: ${p.name} (${p.sku}) with ${p.stock} units.`,
      );
      S.save();
      return ok(p);
    },

    // Stock is NOT editable here – it only changes through Inventory/Orders so history stays accurate.
    update(id, input) {
      const p = Products.get(id);
      if (!p) return fail("Product not found.");
      const { errors, clean } = Products.validate(
        { ...input, stock: p.stock },
        id,
        false,
      );
      if (Object.keys(errors).length)
        return fail("Please fix the highlighted fields.", errors);
      const changes = [];
      ["name", "sku", "category", "price", "lowStockThreshold"].forEach((k) => {
        if (p[k] !== clean[k]) {
          changes.push(`${k}: ${p[k]} → ${clean[k]}`);
          p[k] = clean[k];
        }
      });
      if (!changes.length) return ok(p, { changed: false });
      p.updatedAt = nowISO();
      log(
        "product.updated",
        `Product updated: ${p.name} (${p.sku}) – ${changes.join("; ")}.`,
      );
      S.save();
      return ok(p, { changed: true });
    },

    remove(id) {
      const p = Products.get(id);
      if (!p) return fail("Product not found.");
      const open = db().orders.filter(
        (o) =>
          ["Pending", "Processing"].includes(o.status) &&
          o.items.some((i) => i.productId === id),
      );
      if (open.length)
        return fail(
          `Cannot delete: open orders contain this product (${open.map((o) => o.id).join(", ")}).`,
        );
      db().products = db().products.filter((x) => x.id !== id);
      log("product.deleted", `Product deleted: ${p.name} (${p.sku}).`);
      S.save();
      return ok(p);
    },

    // CSV import
    importCSV(matrix) {
      if (matrix.length < 2) return fail("CSV has no data rows.");
      const header = matrix[0].map((h) =>
        h.trim().toLowerCase().replace(/[\s_]/g, ""),
      );
      const idx = (k) => header.indexOf(k);
      const required = [
        "name",
        "sku",
        "category",
        "price",
        "stock",
        "lowstockthreshold",
      ];
      const missing = required.filter((k) => idx(k) < 0);
      if (missing.length)
        return fail("Missing columns: " + missing.join(", ") + ".");
      let added = 0;
      const skipped = [];
      matrix.slice(1).forEach((row, i) => {
        const r = Products.add({
          name: row[idx("name")],
          sku: row[idx("sku")],
          category: row[idx("category")],
          price: row[idx("price")],
          stock: row[idx("stock")],
          lowStockThreshold: row[idx("lowstockthreshold")],
        });
        if (r.ok) added++;
        else skipped.push(`Row ${i + 2}: ${Object.values(r.errors).join(" ")}`);
      });
      return ok({ added, skipped });
    },
  };
  return Products;
})();
