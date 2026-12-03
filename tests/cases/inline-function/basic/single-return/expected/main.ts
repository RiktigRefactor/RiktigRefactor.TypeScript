export {};

function double(amount: number): number {
    return amount * 2;
}

function run(): number {
    const amount: number = 21;
    const result = (amount * 2);
    return result;
}

if (run() !== 42) throw new Error("run");
