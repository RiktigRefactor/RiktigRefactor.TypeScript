type Total = typeof import("./order.js").sum;
const lazy = await import("./order.js");
const total: Total = lazy.sum;
if (total() !== 1) throw new Error();
