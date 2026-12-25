import { Order, total } from "../src/order.js";

const pick = total;
if (pick(new Order(), 1) !== 2) throw new Error("wrong");
