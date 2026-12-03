export {};

function run() {
    const { /*|*/first } = { first: 1 };
    return first + 1;
}

if (run() !== 2) throw new Error("run");
