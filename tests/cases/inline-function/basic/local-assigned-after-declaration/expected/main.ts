export {};

function pick(flagValue: number): number {
    let chosen: number;
    chosen = flagValue * 2;
    return chosen;
}

function run(): number {
    let sum = 0;
    for (let n = 0; n < 3; n++) {
        const flagValue: number = n;
        let chosen: number;
        chosen = flagValue * 2;
        const value = chosen;
        sum += value;
    }
    return sum;
}

if (run() !== 6) throw new Error("run");
