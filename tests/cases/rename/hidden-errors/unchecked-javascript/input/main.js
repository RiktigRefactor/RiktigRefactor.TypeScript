import { totalOf } from "./order.js";
const order = {};
order.total = 7;
if (totalOf(order) !== 7) throw new Error();
