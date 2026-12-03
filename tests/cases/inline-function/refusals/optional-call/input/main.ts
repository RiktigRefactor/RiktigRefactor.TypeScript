export {};

function one(ignored: number): number {
    return 1;
}

function run(): number | undefined {
    return /*|*/one?.(0);
}

if (run() !== 1) throw new Error("run");
