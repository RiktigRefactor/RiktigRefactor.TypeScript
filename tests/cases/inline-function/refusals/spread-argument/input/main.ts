export {};

function plus(left: number, right: number): number {
    return left + right;
}

function run(): number {
    const pair: [number, number] = [1, 2];
    return /*|*/plus(...pair);
}

if (run() !== 3) throw new Error("run");
