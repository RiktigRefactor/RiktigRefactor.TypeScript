import { Order, total } from "./order.js";
import { other } from "./other.js";
if (total(new Order(2), 3) + other !== 16) throw new Error("behavior changed");
