export {};

interface QuoteLine {
    readonly a: number;
    readonly b: number;
}

function add({ a, b }: QuoteLine) { return a + b; }
if (add({ a: 1, b: 2 }) !== 3) throw new Error("add");
