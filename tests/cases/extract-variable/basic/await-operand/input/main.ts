const trace: string[] = [];
async function load() {
    trace.push("load");
    return 5;
}
async function run() {
    const value = await /*[*/load()/*]*/;
    return value + 1;
}

run().then((value) => {
    if (value !== 6 || trace.join() !== "load") throw new Error("await");
});
export {};
