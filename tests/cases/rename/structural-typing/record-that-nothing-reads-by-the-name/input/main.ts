import type { Order } from "./order.js";
const sum = (values: Record<string, number>) => Object.values(values).reduce((a, b) => a + b, values.tax);
const order: Order = { total: 10, tax: 2 };
if (sum(order) !== 14 || order.total !== 10) throw new Error();
