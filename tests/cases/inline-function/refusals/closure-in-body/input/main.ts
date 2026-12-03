export {};

function sumOf(items: number[]): number {
    let total = 0;
    items.forEach((item) => (total += item));
    return total;
}

function run(): number {
    return /*|*/sumOf([1, 2, 3]);
}

if (run() !== 6) throw new Error("run");
