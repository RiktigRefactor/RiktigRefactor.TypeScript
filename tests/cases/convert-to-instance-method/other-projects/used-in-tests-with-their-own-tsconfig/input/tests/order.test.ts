import { Order, total } from "../src/order.js";

if (total(new Order(), 3) !== 6) throw new Error("wrong");
