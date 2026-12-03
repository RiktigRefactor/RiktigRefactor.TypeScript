export {};

function add(left: number, right: number): number {
    return left + right;
}

function run(): number {
    return /*|*/add(2, 3) * 4;
}

if (run() !== 20) throw new Error("run");
