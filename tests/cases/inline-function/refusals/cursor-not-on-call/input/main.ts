export {};

function one(ignored: number): number {
    return 1;
}

function run(): number {
    const reference = /*|*/one;
    return reference(0);
}

if (run() !== 1) throw new Error("run");
