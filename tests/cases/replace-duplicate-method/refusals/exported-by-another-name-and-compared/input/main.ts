declare const require: any;
const { addTax, gross } = require("./order.js");
if (new Set([addTax, gross]).size !== 2) throw new Error("wrong");
export {};
