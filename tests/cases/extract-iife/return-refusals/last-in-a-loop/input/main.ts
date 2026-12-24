export const log: number[] = [];

function visit(values: number[]) {
    for (const value of values) {
        log.push(value);
        /*[*/if (value > 1) return;/*]*/
    }
}

visit([1, 2, 3]);
if (log.join() !== "1,2") throw new Error(log.join());
