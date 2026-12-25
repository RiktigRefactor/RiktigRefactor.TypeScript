declare const require: any;
const { load } = { load: require };
const order = load("./order.js") as typeof import("./order.js");
if (new Set([order.addTax, order.withTax]).size !== 2) throw new Error("wrong");
export {};
