export {};

const rate = 2;

function scaled(base: number): number {
    return base * rate;
}

function run(): number {
    const rate = 10;
    return /*|*/scaled(3) + rate;
}

if (run() !== 16) throw new Error("run");
