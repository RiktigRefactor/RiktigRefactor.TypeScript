export {};

function run(/*|*/value: number) {
    return value + 1;
}

if (run(1) !== 2) throw new Error("run");
