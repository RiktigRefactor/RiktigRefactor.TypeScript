export async function load(values: Promise<number[]>) {
    const loaded = await values;
    return total(loaded);
}

function total(loaded: number[]): number {
    return loaded.reduce((sum, value) => sum + value, 0);
}

load(Promise.resolve([1, 2, 3])).then((sum) => {
    if (sum !== 6) throw new Error(String(sum));
});
