export {};

function inc(value: number): number {
    return value + 1;
}

const run = (): number => /*|*/inc(1);

if (run() !== 2) throw new Error("run");
