export {};

function factorial(n: number): number {
    return n <= 1 ? 1 : n * factorial(n - 1);
}

if (factorial(5) !== 120 || factorial(4) !== 24) throw new Error("wrong factorial");
