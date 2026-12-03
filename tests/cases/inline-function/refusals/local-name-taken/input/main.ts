export {};

function area(side: number): number {
    const product = side * side;
    return product;
}

function run(): number {
    const product = 1;
    return /*|*/area(3) + product;
}

if (run() !== 10) throw new Error("run");
