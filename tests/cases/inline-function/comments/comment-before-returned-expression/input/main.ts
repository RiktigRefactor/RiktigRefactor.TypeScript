export {};

function plusOne(value: number): number {
    return /* the next one */ value + 1;
}

function run(): number {
    return /*|*/plusOne(1);
}

if (run() !== 2) throw new Error("run");
