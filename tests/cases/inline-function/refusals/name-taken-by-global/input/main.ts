export {};

const scale = 3;

function grow(scale: number): number {
    return scale + 1;
}

function run(): number {
    return /*|*/grow(1) + scale;
}

if (run() !== 5) throw new Error("run");
