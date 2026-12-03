export {};

function upTo(limit: number): number[] {
    const first = 1;
    return [first, limit];
}

function run(): number {
    let total = 0;
    for (const entry of /*|*/upTo(4)) total += entry;
    return total;
}

if (run() !== 5) throw new Error("run");
