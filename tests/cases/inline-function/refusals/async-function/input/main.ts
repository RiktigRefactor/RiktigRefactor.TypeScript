export {};

async function later(value: number): Promise<number> {
    return value + 1;
}

async function run(): Promise<number> {
    return /*|*/later(1);
}

run().then((result) => {
    if (result !== 2) throw new Error("run");
});
