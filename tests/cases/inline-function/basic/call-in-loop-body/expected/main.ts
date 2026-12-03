export {};

function square(root: number): number {
    const product = root * root;
    return product;
}

function run(): number {
    let total = 0;
    for (let n = 1; n <= 3; n++) {
        const root: number = n;
        const product = root * root;
        const value = product;
        total += value;
    }
    return total;
}

if (run() !== 14) throw new Error("run");
