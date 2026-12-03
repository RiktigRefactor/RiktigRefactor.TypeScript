export {};

function run() {
    return 2;
}

if (run() !== 2) throw new Error(String(run()));
