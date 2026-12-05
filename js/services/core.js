window.SF = window.SF || {};
SF.Services = SF.Services || {};

// Shared helpers used by every service
SF.Services.core = (() => {
  const S = SF.Store;
  const db = () => S.get();
  const nowISO = () => new Date().toISOString();
  const ok = (data, extra = {}) => ({ ok: true, data, ...extra });
  const fail = (message, errors = {}) => ({ ok: false, message, errors });
  const toNum = (v) => {
    const s = String(v ?? "").trim();
    return s === "" ? NaN : Number(s);
  };
  const round2 = (n) => Math.round(n * 100) / 100;

  function recordStock(p, type, quantity, before, after, reason, source) {
    const d = db();
    d.stockHistory.unshift({
      id: S.nextId("stock"),
      productId: p.id,
      productName: p.name,
      sku: p.sku,
      type,
      quantity,
      before,
      after,
      reason,
      source,
      timestamp: nowISO(),
    });
    if (d.stockHistory.length > 1000) d.stockHistory.length = 1000;
  }

  // The ONLY place where stock changes. Guarantees stock never goes negative.
  function changeStock(p, delta, reason, source) {
    const before = p.stock,
      after = before + delta;
    if (after < 0)
      throw new Error(`Stock for "${p.name}" cannot go below zero.`);
    p.stock = after;
    p.updatedAt = nowISO();
    recordStock(
      p,
      delta >= 0 ? "increase" : "decrease",
      Math.abs(delta),
      before,
      after,
      reason,
      source,
    );
  }

  return { db, nowISO, ok, fail, toNum, round2, recordStock, changeStock };
})();
