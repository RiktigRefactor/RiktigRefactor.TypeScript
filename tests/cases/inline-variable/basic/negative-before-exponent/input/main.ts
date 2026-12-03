export {};

function run() {
    const /*|*/negative = -3;
    return negative ** 2;
}

if (run() !== 9) throw new Error(String(run()));
