export {};

const offset = 100;

function shift(position: number): number {
    return position + offset;
}

function run(): number {
    const unrelated = 5;
    const position: number = unrelated;
    return (position + offset);
}

if (run() !== 105) throw new Error("run");
