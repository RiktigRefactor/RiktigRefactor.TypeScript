export {};

function* count() {
    yield 1;
    yield 2;
}

async function outer() {
    return [...count()];
}

outer().then((list) => {
    if (list.join() !== "1,2") throw new Error(list.join());
});
