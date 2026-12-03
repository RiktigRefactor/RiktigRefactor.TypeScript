export {};

function run() {
    const first = 1;

    let /*|*/second = [first];

    const third = first + 2;
    return third;
}

if (run() !== 3) throw new Error(String(run()));
