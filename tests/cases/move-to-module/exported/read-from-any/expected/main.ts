declare const require: any;
const { load } = { load: require };
const order = load("./order.js");

if (order.total(2) !== 4) throw new Error(String(order.total(2)));
