const order: string[] = [];

async function* items(stop: boolean) {
    ((stop: boolean): void => {
        if (stop) return;
        order.push("end");
    })(stop);
}

async function main() {
    const finished = items(true)
        .next()
        .then(() => order.push("done"));
    const ticks = Promise.resolve()
        .then(() => order.push("t1"))
        .then(() => order.push("t2"))
        .then(() => order.push("t3"));
    await Promise.all([finished, ticks]);
    if (order.join() !== "done,t1,t2,t3") throw new Error(order.join());
}

void main();

export {};
