export {};

const cache = new Map<TemplateStringsArray, number>();

function once(strings: TemplateStringsArray) {
    cache.set(strings, (cache.get(strings) ?? 0) + 1);
    return cache.get(strings);
}

function addTax() {
    return once`tax`;
}

function /*|*/withTax() {
    return once`tax`;
}

if (addTax() !== 1 || withTax() !== 1) throw new Error("wrong");
