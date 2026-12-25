declare const require: any;
const { load } = { load: require };
const order = load("./order.js");

function check(object: any, name: string) {
    if (typeof object[name] !== "function") throw new Error("There is no such export.");
}

check(order, "total");
export {};
