export {};

function run() {
    const first = 1;

    const third = first + 2;
    return third;
}

if (run() !== 3) throw new Error(String(run()));
