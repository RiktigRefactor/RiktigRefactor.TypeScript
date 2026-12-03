export {};

function widen(value: number | string): string {
    return String(value);
}

function run(): string {
    const value: number | string = 7;
    const text = String(value);
    return text;
}

if (run() !== "7") throw new Error("run");
