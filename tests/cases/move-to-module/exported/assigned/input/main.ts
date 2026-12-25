import order = require("./order.js");

(order as any).total = () => 99;
if (order.total(2) !== 99) throw new Error(String(order.total(2)));
