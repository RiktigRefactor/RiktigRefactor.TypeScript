export {};

function pad(text: string, width: number = 3): string {
    return text.padEnd(width, "-");
}

function run(): string {
    return /*|*/pad("a", 2);
}

if (run() !== "a-") throw new Error("run");
