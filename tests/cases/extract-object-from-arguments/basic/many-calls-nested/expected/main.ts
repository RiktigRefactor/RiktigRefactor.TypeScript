export {};

interface Point {
    readonly x: number;
    readonly y: number;
}

function sum({ x, y }: Point): number {
    return y === 0 ? x : sum({ x: x + 1, y: y - 1 });
}

if (sum({ x: sum({ x: 1, y: 1 }), y: 2 }) !== 4) throw new Error("nested");
