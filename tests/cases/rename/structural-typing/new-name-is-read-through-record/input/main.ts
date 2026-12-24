import type { Order } from "./order.js";
const discount = (values: Record<string, number>) => values.discount ?? 0;
const order: Order = { total: 10 };
if (discount(order) !== 0) throw new Error();
