export {};

function run() {
    const step = 2;
    let total = 0;
    for (let index = 0; index < 3; index++) {
        let /*|*/doubled = step * 2;
        total += index;
    }
    return total;
}

if (run() !== 3) throw new Error(String(run()));
