export {};

function tripled(value: number): number {
    // Three times, as agreed.
    const result = value * 3;
    return result;
}

function run(): number {
    const value: number = 2;
    const result = value * 3;
    return result;
}

if (run() !== 6) throw new Error("run");
