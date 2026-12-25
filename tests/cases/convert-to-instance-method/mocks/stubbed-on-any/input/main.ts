declare const require: any;
const { load } = { load: require };
const order = load("./order.js");

function stub(object: any, name: string) {
    if (typeof object[name] !== "function") throw new Error("There is nothing to stub.");
}

stub(order, "total");
export {};
