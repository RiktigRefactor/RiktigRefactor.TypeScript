export {};

function factorial(count: number): number {
    return count <= 1 ? 1 : count * factorial(count - 1);
}

function run(): number {
    return /*|*/factorial(4);
}

if (run() !== 24) throw new Error("run");
