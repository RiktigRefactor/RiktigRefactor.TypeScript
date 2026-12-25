import * as order from "./order.js";

function stub(object: any, name: string, replacement: unknown) {
    object[name] = replacement;
}

stub(order, "total", () => 99);
if (order.total(2) !== 99) throw new Error(String(order.total(2)));
