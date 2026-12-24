const log: number[] = [];

function run(value: number) {
    log.push(value);
    /*[*/"use strict";
    if (value > 0) return log.length;
    return 0;/*]*/
}

if (run(1) !== 1) throw new Error("run");
