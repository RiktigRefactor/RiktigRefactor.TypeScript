export {};

function pick(flagValue: number): number {
    let chosen: number;
    chosen = flagValue * 2;
    return chosen;
}

function run(): number {
    let sum = 0;
    for (let n = 0; n < 3; n++) {
        const value = /*|*/pick(n);
        sum += value;
    }
    return sum;
}

if (run() !== 6) throw new Error("run");
