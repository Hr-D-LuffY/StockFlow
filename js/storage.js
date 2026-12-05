window.SF = window.SF || {};

SF.Store = (() => {
  const KEY = "stockflow_data_v1";
  let state = null;
  let recovered = false;

  function nextId(kind) {
    const prefix = { product: "PRD", order: "ORD", stock: "STK", log: "LOG" }[
      kind
    ];
    state.counters[kind] += 1;
    return `${prefix}-${String(state.counters[kind]).padStart(4, "0")}`;
  }

  function seed() {
    state = {
      products: [],
      orders: [],
      stockHistory: [],
      activity: [],
      counters: { product: 0, order: 1000, stock: 0, log: 0 },
    };
    const day = 864e5,
      now = Date.now();
    const iso = (d) => new Date(now - d * day).toISOString();

    // name, sku, category, price, stock (current), threshold
    [
      ["Wireless Mouse", "WM-100", "Electronics", 24.99, 40, 10],
      ["Mechanical Keyboard", "KB-200", "Electronics", 79.5, 8, 10],
      ["USB-C Cable 1m", "UC-010", "Accessories", 9.99, 120, 25],
      ["Laptop Stand", "LS-300", "Accessories", 34, 5, 8],
      ['27" Monitor', "MN-270", "Electronics", 219, 0, 5],
      ["Desk Lamp", "DL-050", "Home Office", 29.9, 18, 6],
      ["Notebook A5 (3-pack)", "NB-A53", "Stationery", 12.5, 60, 15],
      ["Ergonomic Chair", "EC-900", "Home Office", 189, 3, 4],
    ].forEach(([name, sku, category, price, stock, lowStockThreshold]) => {
      state.products.push({
        id: nextId("product"),
        name,
        sku,
        category,
        price,
        stock,
        lowStockThreshold,
        createdAt: iso(14),
        updatedAt: iso(14),
      });
    });

    const byIdx = (i) => state.products[i];
    const mk = (customerName, customerEmail, lines, status, daysAgo) => {
      const items = lines.map(([i, q]) => ({
        productId: byIdx(i).id,
        name: byIdx(i).name,
        sku: byIdx(i).sku,
        price: byIdx(i).price,
        quantity: q,
      }));
      const total =
        Math.round(items.reduce((s, x) => s + x.price * x.quantity, 0) * 100) /
        100;
      state.orders.push({
        id: nextId("order"),
        customerName,
        customerEmail,
        items,
        total,
        status,
        stockRestored: status === "Cancelled",
        createdAt: iso(daysAgo),
        updatedAt: iso(daysAgo),
        history: [{ status, timestamp: iso(daysAgo) }],
      });
    };
    mk(
      "Alice Demo",
      "alice@example.com",
      [
        [0, 2],
        [2, 3],
      ],
      "Completed",
      6,
    );
    mk(
      "Bob Sample",
      "bob@example.com",
      [
        [1, 1],
        [3, 1],
      ],
      "Completed",
      4,
    );
    mk("Cara Test", "", [[7, 1]], "Processing", 2);
    mk("Dan Example", "dan@example.com", [[5, 2]], "Pending", 1);
    mk("Eve Sample", "", [[4, 1]], "Cancelled", 3);
    state.orders.reverse(); // newest first

    state.activity.unshift({
      id: nextId("log"),
      type: "system",
      description: "Demo data loaded (fictional products and orders).",
      timestamp: iso(0),
    });
    return state;
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      console.error("Could not save to localStorage", e);
      throw new Error("Storage is full or unavailable.");
    }
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed.products) || !Array.isArray(parsed.orders))
          throw new Error("bad shape");
        state = parsed;
      } else {
        seed();
        save();
      }
    } catch (e) {
      console.warn("Stored data invalid, re-seeding", e);
      recovered = true;
      seed();
      try {
        save();
      } catch (_) {}
    }
    return state;
  }

  function reset() {
    localStorage.removeItem(KEY);
    seed();
    save();
  }

  return {
    load,
    save,
    reset,
    nextId,
    get: () => state,
    wasRecovered: () => recovered,
  };
})();
