export {};

function increment(step: number): number {
    return step + 1;
}

function run(): number {
    const first = increment(1);
    const second = /*|*/increment(first);
    return second;
}

if (run() !== 3) throw new Error("run");
