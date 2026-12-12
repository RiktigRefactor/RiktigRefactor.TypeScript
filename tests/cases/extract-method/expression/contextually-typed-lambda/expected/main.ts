function run(factor: number) {
    const scale: (value: number) => number = extracted(factor);
    return scale(2);
}

function extracted(factor: number): (value: number) => number {
    return (value) => value * factor;
}

if (run(3) !== 6) throw new Error("run");

export {};
