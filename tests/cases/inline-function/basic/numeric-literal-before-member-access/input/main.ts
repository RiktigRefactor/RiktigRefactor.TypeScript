export {};

function five(ignored: number): number {
    return 5;
}

function run(): string {
    return /*|*/five(0).toFixed(1);
}

if (run() !== "5.0") throw new Error("run");
