export {};

function sign(input: number): string {
    return input < 0 ? "negative" : "other";
}

function run(): string {
    return /*|*/sign(-1) + "!";
}

if (run() !== "negative!") throw new Error("run");
