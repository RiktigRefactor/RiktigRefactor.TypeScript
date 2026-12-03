export {};

function label(text: string, suffix?: string): string {
    return text + (suffix ?? "");
}

function run(): string {
    return /*|*/label("a", "b");
}

if (run() !== "ab") throw new Error("run");
