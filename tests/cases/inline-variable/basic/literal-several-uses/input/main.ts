export {};

function run() {
    const /*|*/rate = 3;
    return rate * 2 + rate;
}

if (run() !== 9) throw new Error(String(run()));
