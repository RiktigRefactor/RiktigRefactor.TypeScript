import { rate } from "./rates.js";

export function invoice(price: number, qty: number) {
    return /*[*/price * qty/*]*/ * rate;
}

if (invoice(3, 4) !== 24) throw new Error("invoice");
