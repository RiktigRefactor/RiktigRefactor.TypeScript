export {};

const offset = 100;

function shift(position: number): number {
    return position + offset;
}

function run(): number {
    const unrelated = 5;
    return /*|*/shift(unrelated);
}

if (run() !== 105) throw new Error("run");
