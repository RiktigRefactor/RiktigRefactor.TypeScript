import { Order } from "./order.js";
if (new Order(2).total(3) !== 6) throw new Error("behavior changed");
