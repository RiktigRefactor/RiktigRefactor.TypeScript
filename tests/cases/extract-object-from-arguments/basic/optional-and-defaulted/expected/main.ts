export {};

interface QuoteLine {
    readonly price: number;
    readonly qty?: number;
    readonly note?: string;
}

function quote({ price, qty = 1, note }: QuoteLine): string {
    return price * qty + (note ?? "");
}

if (quote({ price: 5 }) !== "5") throw new Error("omitted");
if (quote({ price: 5, qty: 2 }) !== "10") throw new Error("one");
if (quote({ price: 5, qty: undefined, note: "!" }) !== "5!") throw new Error("undefined default");
if (quote({ price: 5, qty: 3, note: "?" }) !== "15?") throw new Error("all");
