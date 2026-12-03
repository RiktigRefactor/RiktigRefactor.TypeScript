export {};

function /*|*/quote(price: number, qty = 1, note?: string): string {
    return price * qty + (note ?? "");
}

if (quote(5) !== "5") throw new Error("omitted");
if (quote(5, 2) !== "10") throw new Error("one");
if (quote(5, undefined, "!") !== "5!") throw new Error("undefined default");
if (quote(5, 3, "?") !== "15?") throw new Error("all");
