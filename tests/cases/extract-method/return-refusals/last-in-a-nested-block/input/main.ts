export const log: string[] = [];

function visit(value: number) {
    if (value > 0) {
        /*[*/return;/*]*/
    }
    log.push("visited");
}

visit(0);
if (log.length !== 1) throw new Error("visit");
