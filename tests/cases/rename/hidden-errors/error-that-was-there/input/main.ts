import { totalOf } from "./order.js";
const partial = { total: 7 };
if (totalOf(partial) !== 7) throw new Error();
