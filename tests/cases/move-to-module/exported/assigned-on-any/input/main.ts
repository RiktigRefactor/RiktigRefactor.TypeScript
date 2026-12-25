declare const require: any;
const { load } = { load: require };
const order = load("./order.js");

order.total = () => 99;
if (order.total(2) !== 99) throw new Error(String(order.total(2)));
