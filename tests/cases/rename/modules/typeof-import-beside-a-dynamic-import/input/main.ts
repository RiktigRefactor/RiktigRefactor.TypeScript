type Total = typeof import("./order.js").total;
const lazy = await import("./order.js");
const total: Total = lazy.total;
if (total() !== 1) throw new Error();
