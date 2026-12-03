export {};

function run(input: number) {
    const base = 10;
    let /*|*/copy = input * 2 + base;
    return input;
}

if (run(4) !== 4) throw new Error(String(run(4)));
