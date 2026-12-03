export {};

function clampDown(input: number): number {
    if (input > 10) {
        return 10;
    }
    return input;
}

function run(): number {
    return /*|*/clampDown(50);
}

if (run() !== 10) throw new Error("run");
