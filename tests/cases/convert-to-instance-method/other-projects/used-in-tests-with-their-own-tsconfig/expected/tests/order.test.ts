import { Order } from "../src/order.js";

if (new Order().total(3) !== 6) throw new Error("wrong");
