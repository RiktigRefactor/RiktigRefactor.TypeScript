export {};

function /*|*/sum(x: number, y: number): number {
    return y === 0 ? x : sum(x + 1, y - 1);
}

if (sum(sum(1, 1), 2) !== 4) throw new Error("nested");
