export {};

function double(amount: number): number {
    return amount * 2;
}

function run(): number {
    const result = /*|*/double(21);
    return result;
}

if (run() !== 42) throw new Error("run");
