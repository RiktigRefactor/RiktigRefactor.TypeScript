export {};

function sign(input: number): string {
    return input < 0 ? "negative" : "other";
}

function run(): string {
    const input: number = -1;
    return (input < 0 ? "negative" : "other") + "!";
}

if (run() !== "negative!") throw new Error("run");
