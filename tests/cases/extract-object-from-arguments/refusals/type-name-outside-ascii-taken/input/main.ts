export {};

interface Größe {
    width: number;
}
const size: Größe = { width: 1 };
if (size.width !== 1) throw new Error("size");

function add(a: number, b: number): number {
    return a + b;
}

if (/*|*/add(1, 2) !== 3) throw new Error("call");
