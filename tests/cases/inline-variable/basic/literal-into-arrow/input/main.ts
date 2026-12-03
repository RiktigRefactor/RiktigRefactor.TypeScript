export {};

function run() {
    const /*|*/limit = 5;
    const check = (value: number) => value < limit;
    return [3, 9].filter(check).length + (limit > 4 ? 1 : 0);
}

if (run() !== 2) throw new Error(String(run()));
