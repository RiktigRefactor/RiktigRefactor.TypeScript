export {};

function total(...values: number[]): number {
    return values.length;
}

function run(): number {
    return /*|*/total(1, 2);
}

if (run() !== 2) throw new Error("run");
