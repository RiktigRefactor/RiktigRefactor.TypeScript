export {};

async function outer() {
    function* /*|*/count() {
        yield 1;
        yield 2;
    }
    return [...count()];
}

outer().then((list) => {
    if (list.join() !== "1,2") throw new Error(list.join());
});
