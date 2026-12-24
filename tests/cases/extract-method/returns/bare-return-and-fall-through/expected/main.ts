export const log: number[] = [];

function positive(value: number): void {
    return extracted(value);
}

function extracted(value: number): void {
    if (value < 0) return;
    log.push(value);
}

positive(-1);
positive(2);
if (log.join() !== "2") throw new Error(log.join());
