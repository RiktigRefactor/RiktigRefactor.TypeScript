export {};

function widen(value: number | string): string {
    return String(value);
}

function run(): string {
    const text = /*|*/widen(7);
    return text;
}

if (run() !== "7") throw new Error("run");
