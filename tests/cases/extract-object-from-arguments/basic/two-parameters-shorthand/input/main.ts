export {};

function /*|*/quote(sku: string, price: number, qty: number): string {
    return sku + ":" + price * qty;
}

const price = 4;
const qty = 3;
if (quote("a", price, qty) !== "a:12") throw new Error("shorthand");
if (quote("b", 2 + 1, qty + 1) !== "b:12") throw new Error("expressions");
