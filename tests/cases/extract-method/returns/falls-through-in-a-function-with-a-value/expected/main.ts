function half(value: number): number | undefined {
    return extracted(value);
}

function extracted(value: number): number | undefined {
    if (value % 2 === 0) return value / 2;
}

if (half(4) !== 2 || half(3) !== undefined) throw new Error("half");

export {};
