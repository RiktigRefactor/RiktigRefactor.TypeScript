import total, { Order } from "./order.js";
if (total(new Order(2), 3) !== 6) throw new Error("behavior changed");
