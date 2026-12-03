export {};

function sum(items: number[]): number {
    return items.length === 0 ? 0 : items[0] + sum(items.slice(1));
}

function /*|*/total(items: number[]): number {
    return items.length === 0 ? 0 : items[0] + total(items.slice(1));
}

function report() {
    return total([1, 2, 3]) + sum([4]);
}

if (report() !== 10) throw new Error(String(report()));
