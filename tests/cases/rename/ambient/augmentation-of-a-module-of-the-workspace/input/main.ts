import type { Order } from "./order.js";
import "./tax.js";
const order: Order = { total: 1, tax: 2 };
if (order.tax !== 2) throw new Error();
