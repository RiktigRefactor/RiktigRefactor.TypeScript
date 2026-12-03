export {};

function normalize(input: number): number {
    let result = input;
    if (result < 0) result = 0;
    return result;
}

function run(): number {
    return /*|*/normalize(-3);
}

if (run() !== 0) throw new Error("run");
