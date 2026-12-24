import { print } from "./print.js";
import type { Order } from "./order.js";
const order: Order = { total: 3 };
if (print(order) !== 3) throw new Error();
