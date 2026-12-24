export const log: number[] = [];

function run(values: number[]) {
    extracted(values);
    log.push(0);
}

function extracted(values: number[]): void {
    values.forEach((value) => {
        if (value < 0) return;
        log.push(value);
    });
}

run([-1, 2]);
if (log.join() !== "2,0") throw new Error(log.join());
