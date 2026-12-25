import { total, type Price } from "./order.js";
import { Order } from "./order.js";
const price: Price = 2;
if (total(new Order(price), 3) !== 6) throw new Error("behavior changed");
