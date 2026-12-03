export {};

let counter = 0;

function tick(): number {
    counter = counter + 1;
    return counter;
}

function run(): number {
    counter = counter + 1;
    const first = counter;
    return first + tick();
}

if (run() !== 3 || counter !== 2) throw new Error("run");
