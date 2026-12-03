export {};

function upTo(limit: number): number[] {
    const first = 1;
    return [first, limit];
}

function run(): number {
    let total = 0;
    const limit: number = 4;
    const first = 1;
    for (const entry of [first, limit]) total += entry;
    return total;
}

if (run() !== 5) throw new Error("run");
