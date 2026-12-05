SF.Services.Stats = (() => {
  const { db, round2 } = SF.Services.core;
  return {
    summary() {
      const { products, orders } = db();
      const completed = orders.filter((o) => o.status === "Completed");
      const sold = new Map();
      orders
        .filter((o) => o.status !== "Cancelled")
        .forEach((o) =>
          o.items.forEach((i) => {
            const e = sold.get(i.productId) || {
              name: i.name,
              sku: i.sku,
              units: 0,
              revenue: 0,
            };
            e.units += i.quantity;
            e.revenue += i.price * i.quantity;
            sold.set(i.productId, e);
          }),
        );
      return {
        totalProducts: products.length,
        totalOrders: orders.length,
        cancelledOrders: orders.filter((o) => o.status === "Cancelled").length,
        openOrders: orders.filter((o) =>
          ["Pending", "Processing"].includes(o.status),
        ).length,
        revenue: round2(completed.reduce((s, o) => s + o.total, 0)), // completed orders only
        lowStock: SF.Services.Inventory.lowStock(),
        recentOrders: orders
          .slice()
          .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
          .slice(0, 5),
        topSelling: [...sold.values()]
          .sort((a, b) => b.units - a.units)
          .slice(0, 5),
      };
    },
  };
})();
