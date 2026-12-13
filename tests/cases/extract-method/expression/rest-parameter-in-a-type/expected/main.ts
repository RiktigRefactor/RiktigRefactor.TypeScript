function total(...values: number[]) {
    const count = (...items: number[]) => items.length;
    return countAll(count, values);
}

function countAll(count: (...items: number[]) => number, values: number[]): number {
    return count(...values);
}

if (total(1, 2) !== 2) throw new Error("total");

export {};
