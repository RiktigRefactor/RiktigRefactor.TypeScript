export {};

function* counting(limit: number): Generator<number, number> {
    yield limit;
    return limit + 1;
}

function run(): number {
    return /*|*/counting(1).next().value;
}

if (run() !== 1) throw new Error("run");
