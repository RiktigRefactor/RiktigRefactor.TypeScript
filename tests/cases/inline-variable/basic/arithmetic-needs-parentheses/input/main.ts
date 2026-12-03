export {};

const base = 2;
const extra = 3;

function run() {
    const /*|*/sum = base + extra;
    return sum * 4;
}

if (run() !== 20) throw new Error(String(run()));
