export const log: number[] = [];

async function record(value: number): Promise<void> {
    return ((value: number): void | PromiseLike<void> => {
        if (value < 0) return;
        log.push(value);
    })(value);
}

async function main() {
    await record(-1);
    await record(2);
    if (log.join() !== "2") throw new Error(log.join());
}

void main();
