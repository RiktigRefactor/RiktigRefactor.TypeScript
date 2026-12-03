export {};

interface Box {
    readonly value: number;
}

function double({ value }: Box): number {
    return value * 2;
}

if (double({ value: 4 }) !== 8) throw new Error("single");
