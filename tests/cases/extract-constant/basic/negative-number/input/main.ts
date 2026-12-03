function floor(value: number) {
    return Math.max(value, /*[*/-10/*]*/);
}

if (floor(-50) !== -10 || floor(3) !== 3) throw new Error("floor");
export {};
