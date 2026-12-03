export interface Pair {
    readonly a: number;
    readonly b: number;
}

export function add({ a, b }: Pair): number {
    return a + b;
}

if (add({ a: 1, b: 2 }) !== 3) throw new Error("add");
