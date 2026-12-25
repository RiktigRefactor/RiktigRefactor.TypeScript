declare const require: any;

const order = require("./order.js");

if (order.total(2) !== 4) throw new Error(String(order.total(2)));
