export {};

function add(a: number, b: number): number {
    return a + b;
}

if (/*|*/add(1, 2) !== 3) throw new Error("call");
