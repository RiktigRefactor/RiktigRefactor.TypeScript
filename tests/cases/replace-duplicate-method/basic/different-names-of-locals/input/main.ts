export {};

function total<T>(items: T[], price: (item: T) => number) {
    let sum = 0;
    for (const item of items) sum += price(item);
    return sum;
}

function /*|*/add<Entry>(entries: Entry[], cost: (entry: Entry) => number) {
    let result = 0;
    for (const entry of entries) result += cost(entry);
    return result;
}

if (add([1, 2], (n) => n * 2) !== 6 || total(["a"], (s) => s.length) !== 1) throw new Error("wrong");
