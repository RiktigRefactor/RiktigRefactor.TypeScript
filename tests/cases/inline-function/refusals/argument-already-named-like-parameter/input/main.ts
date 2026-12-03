export {};

function half(amount: number): number {
    return amount / 2;
}

function run(amount: number): number {
    return /*|*/half(amount);
}

if (run(8) !== 4) throw new Error("run");
