export {};

function identity<Item>(item: Item): Item {
    return item;
}

function run(): number {
    return /*|*/identity(5);
}

if (run() !== 5) throw new Error("run");
