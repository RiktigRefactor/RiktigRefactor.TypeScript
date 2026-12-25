import { total } from "../dist/order.js";

if (total(1) !== 2) throw new Error("wrong");
