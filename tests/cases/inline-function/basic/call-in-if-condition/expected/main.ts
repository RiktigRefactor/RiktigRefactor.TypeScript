export {};

function isEven(candidate: number): boolean {
    const remainder = candidate % 2;
    return remainder === 0;
}

function run(value: number): string {
    const candidate: number = value;
    const remainder = candidate % 2;
    if ((remainder === 0)) {
        return "even";
    }
    return "odd";
}

if (run(4) !== "even" || run(3) !== "odd") throw new Error("run");
