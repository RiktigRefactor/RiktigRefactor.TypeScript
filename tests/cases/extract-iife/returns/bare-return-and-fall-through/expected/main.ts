export const log: number[] = [];

function positive(value: number): void {
    return ((value: number): void => {
        if (value < 0) return;
        log.push(value);
    })(value);
}

positive(-1);
positive(2);
if (log.join() !== "2") throw new Error(log.join());
