import type { Order } from "./order.js";
const sum = (values: Record<string, number>) => Object.values(values).reduce((a, b) => a + b, values.tax);
const order: Order = { sum: 10, tax: 2 };
if (sum(order) !== 14 || order.sum !== 10) throw new Error();
