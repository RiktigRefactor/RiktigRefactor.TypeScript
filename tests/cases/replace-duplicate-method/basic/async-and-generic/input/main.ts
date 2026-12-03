export {};

async function first<T>(items: T[]): Promise<T | undefined> {
    return items[0];
}

async function /*|*/head<T>(items: T[]): Promise<T | undefined> {
    return items[0];
}

async function main() {
    const a = await first([1, 2]);
    const b = await head(["x"]);
    if (a !== 1 || b !== "x") throw new Error("wrong");
}
main();
