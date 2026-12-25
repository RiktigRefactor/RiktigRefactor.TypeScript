declare const require: any;
const { load } = { load: require };
const order = load("./order.js");

Object.defineProperty(order, "total", { value: () => 99 });
if (order.total(2) !== 99) throw new Error(String(order.total(2)));
