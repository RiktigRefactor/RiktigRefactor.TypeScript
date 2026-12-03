export {};

function run() {
    return 7;
}

if (run() !== 7) throw new Error(String(run()));
