export {};

function tripled(value: number): number {
    // Three times, as agreed.
    const result = value * 3;
    return result;
}

function run(): number {
    return /*|*/tripled(2);
}

if (run() !== 6) throw new Error("run");
