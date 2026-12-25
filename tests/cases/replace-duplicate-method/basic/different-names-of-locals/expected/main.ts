export {};

function total<T>(items: T[], price: (item: T) => number) {
    let sum = 0;
    for (const item of items) sum += price(item);
    return sum;
}

if (total([1, 2], (n) => n * 2) !== 6 || total(["a"], (s) => s.length) !== 1) throw new Error("wrong");
