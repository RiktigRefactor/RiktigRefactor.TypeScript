declare const require: any;
const { Order, sum } = require("./barrel.js");
if (sum(new Order(), 3) !== 6) throw new Error("wrong");
export {};
