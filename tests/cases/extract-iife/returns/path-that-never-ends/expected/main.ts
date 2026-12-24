function firstAbove(limit: number): number {
    let value = 0;
    return ((value: number, limit: number): number => {
        for (;;) {
            value++;
            if (value > limit) return value;
        }
    })(value, limit);
}

if (firstAbove(3) !== 4) throw new Error("firstAbove");

export {};
