import { Order } from "./order.js";
import { other } from "./other.js";
if (new Order(2).total(3) + other !== 16) throw new Error("behavior changed");
