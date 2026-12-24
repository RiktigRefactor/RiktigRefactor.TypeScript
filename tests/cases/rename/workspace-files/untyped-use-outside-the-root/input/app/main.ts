import { show } from "../shared/show.js";
import type { Order } from "./order.js";
const order: Order = { total: 4 };
if (show(order) !== 4) throw new Error();
