export {};

const inc = (value: number): number => {
    return value + 1;
};

function run(): number {
    return /*|*/inc(1);
}

if (run() !== 2) throw new Error("run");
