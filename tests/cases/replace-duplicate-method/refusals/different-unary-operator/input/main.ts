export {};

function first(items: { done: boolean }[]) {
    return items.filter((item) => !item.done).length;
}

function /*|*/second(items: { done: boolean }[]) {
    return items.filter((item) => +item.done).length;
}

const items = [{ done: true }, { done: true }, { done: false }];
if (first(items) !== 1 || second(items) !== 2) throw new Error("wrong");
