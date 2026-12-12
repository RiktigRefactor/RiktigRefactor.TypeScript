const rate = 3;
function scale(value: number) {
    return value * rate;
}

function scaled(base: number) {
    return extracted(base);
}

function extracted(base: number): number {
    return scale(base) + rate;
}

if (scaled(2) !== 9) throw new Error(String(scaled(2)));

export {};
