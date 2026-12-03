export {};

function isEven(candidate: number): boolean {
    const remainder = candidate % 2;
    return remainder === 0;
}

function run(value: number): string {
    if (/*|*/isEven(value)) {
        return "even";
    }
    return "odd";
}

if (run(4) !== "even" || run(3) !== "odd") throw new Error("run");
