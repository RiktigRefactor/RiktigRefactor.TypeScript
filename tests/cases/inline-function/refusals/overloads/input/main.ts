export {};

function show(value: number): string;
function show(value: string): string;
function show(value: number | string): string {
    return String(value);
}

function run(): string {
    return /*|*/show(1);
}

if (run() !== "1") throw new Error("run");
