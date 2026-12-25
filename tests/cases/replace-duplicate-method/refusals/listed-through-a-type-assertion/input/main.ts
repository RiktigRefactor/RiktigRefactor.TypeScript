declare const require: any;
const order = require("./order.js") as typeof import("./order.js");
if (new Set(Object.values(order)).size !== 2) throw new Error("wrong");
export {};
