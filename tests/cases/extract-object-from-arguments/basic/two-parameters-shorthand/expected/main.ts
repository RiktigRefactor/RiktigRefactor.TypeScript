export {};

interface QuoteLine {
    readonly price: number;
    readonly qty: number;
}

function quote(sku: string, { price, qty }: QuoteLine): string {
    return sku + ":" + price * qty;
}

const price = 4;
const qty = 3;
if (quote("a", { price, qty }) !== "a:12") throw new Error("shorthand");
if (quote("b", { price: 2 + 1, qty: qty + 1 }) !== "b:12") throw new Error("expressions");
