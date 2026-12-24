function firstAbove(limit: number): number {
    let value = 0;
    return extracted(value, limit);
}

function extracted(value: number, limit: number): number {
    for (;;) {
        value++;
        if (value > limit) return value;
    }
}

if (firstAbove(3) !== 4) throw new Error("firstAbove");

export {};
