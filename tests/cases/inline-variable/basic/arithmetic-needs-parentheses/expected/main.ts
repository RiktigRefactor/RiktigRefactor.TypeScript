export {};

const base = 2;
const extra = 3;

function run() {
    return (base + extra) * 4;
}

if (run() !== 20) throw new Error(String(run()));
