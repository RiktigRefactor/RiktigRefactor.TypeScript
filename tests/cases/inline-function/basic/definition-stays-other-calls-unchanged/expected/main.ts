export {};

function increment(step: number): number {
    return step + 1;
}

function run(): number {
    const first = increment(1);
    const step: number = first;
    const second = (step + 1);
    return second;
}

if (run() !== 3) throw new Error("run");
