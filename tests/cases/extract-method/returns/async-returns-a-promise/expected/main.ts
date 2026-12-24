const order: string[] = [];

async function load(value: number): Promise<number> {
    return extracted(value);
}

function extracted(value: number): number | PromiseLike<number> {
    if (value < 0) throw new Error("negative");
    return Promise.resolve(value);
}

async function main() {
    const loaded = load(1).then((value) => order.push(`loaded ${value}`));
    const ticks = Promise.resolve()
        .then(() => order.push("t1"))
        .then(() => order.push("t2"))
        .then(() => order.push("t3"));
    await Promise.all([loaded, ticks]);
    if (order.join() !== "t1,t2,loaded 1,t3") throw new Error(order.join());
    const failed = await load(-1).then(
        () => "resolved",
        () => "rejected",
    );
    if (failed !== "rejected") throw new Error(failed);
}

void main();

export {};
