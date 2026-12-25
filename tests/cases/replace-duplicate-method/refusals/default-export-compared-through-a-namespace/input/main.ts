import * as order from "./order.js";
if (new Set([order.addTax, order.default]).size !== 2) throw new Error("wrong");
