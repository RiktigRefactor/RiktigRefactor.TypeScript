declare const require: any;
const { default: total } = require("./order.js");

if ([1, 2].map(total).join() !== "2,4") throw new Error("wrong");
export {};
