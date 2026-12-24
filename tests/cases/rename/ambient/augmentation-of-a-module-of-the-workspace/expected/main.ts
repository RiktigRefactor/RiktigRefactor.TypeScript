import type { Order } from "./order.js";
import "./tax.js";
const order: Order = { total: 1, vat: 2 };
if (order.vat !== 2) throw new Error();
