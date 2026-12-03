export {};

function run() {
    const check = (value: number) => value < 5;
    return [3, 9].filter(check).length + (5 > 4 ? 1 : 0);
}

if (run() !== 2) throw new Error(String(run()));
