import type { Order } from "./order.js";
const report = (values: Record<string, number>) => `${values.total} ${values.tax}`;
const order: Order = { total: 10, tax: 2 };
if (report(order) !== "10 2") throw new Error();
