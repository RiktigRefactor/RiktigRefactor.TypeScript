export const log: number[] = [];

async function record(value: number): Promise<void> {
    return extracted(value);
}

function extracted(value: number): void | PromiseLike<void> {
    if (value < 0) return;
    log.push(value);
}

async function main() {
    await record(-1);
    await record(2);
    if (log.join() !== "2") throw new Error(log.join());
}

void main();
