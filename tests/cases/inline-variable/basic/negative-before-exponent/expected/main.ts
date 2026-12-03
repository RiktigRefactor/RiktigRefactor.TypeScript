export {};

function run() {
    return (-3) ** 2;
}

if (run() !== 9) throw new Error(String(run()));
