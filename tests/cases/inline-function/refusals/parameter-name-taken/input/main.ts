export {};

function half(amount: number): number {
    return amount / 2;
}

function run(): number {
    const amount = 10;
    return /*|*/half(amount + 2);
}

if (run() !== 6) throw new Error("run");
