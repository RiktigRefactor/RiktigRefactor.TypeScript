import type { Bag } from "./order.js";
const key = "total";
const bag: Bag = { total: 3 };
if (bag[key] !== 3) throw new Error();
