export {};

function plusOne(value: number): number {
    return /* the next one */ value + 1;
}

function run(): number {
    const value: number = 1;
    return (value + 1);
}

if (run() !== 2) throw new Error("run");
