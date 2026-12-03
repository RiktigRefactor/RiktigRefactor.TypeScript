export {};

function first(only: number): number {
    return only;
}

function run(): number {
    // @ts-expect-error extra argument on purpose
    return /*|*/first(1, 2);
}

if (run() !== 1) throw new Error("run");
