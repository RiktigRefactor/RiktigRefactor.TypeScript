export {};

function five(ignored: number): number {
    return 5;
}

function run(): string {
    const ignored: number = 0;
    return (5).toFixed(1);
}

if (run() !== "5.0") throw new Error("run");
