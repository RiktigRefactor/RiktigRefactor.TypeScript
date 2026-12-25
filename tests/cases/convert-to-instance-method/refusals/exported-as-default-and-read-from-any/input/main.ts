declare const require: any;
const { load } = { load: require };
const plugin = load("./order.js");
if (plugin.default(new plugin.Order(), 3) !== 6) throw new Error("wrong");
export {};
