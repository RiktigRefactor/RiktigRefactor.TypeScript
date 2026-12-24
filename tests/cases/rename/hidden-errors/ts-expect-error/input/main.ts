import { totalOf } from "./order.js";
const partial = { total: 7 };
// @ts-expect-error The tax is not needed.
if (totalOf(partial) !== 7) throw new Error();
