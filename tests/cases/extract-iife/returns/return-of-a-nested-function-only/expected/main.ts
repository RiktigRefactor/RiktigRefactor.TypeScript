export const log: number[] = [];

function run(values: number[]) {
    ((values: number[]): void => {
        values.forEach((value) => {
            if (value < 0) return;
            log.push(value);
        });
    })(values);
    log.push(0);
}

run([-1, 2]);
if (log.join() !== "2,0") throw new Error(log.join());
