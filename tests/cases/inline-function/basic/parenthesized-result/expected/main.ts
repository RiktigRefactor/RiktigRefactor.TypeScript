export {};

function add(left: number, right: number): number {
    return left + right;
}

function run(): number {
    const left: number = 2;
    const right: number = 3;
    return (left + right) * 4;
}

if (run() !== 20) throw new Error("run");
