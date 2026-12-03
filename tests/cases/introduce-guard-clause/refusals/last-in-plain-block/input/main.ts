export {};

const log: string[] = [];
function run(outer: boolean, inner: boolean) {
    if (outer) {
        /*|*/if (inner) {
            log.push("a");
        }
    }
    log.push("b");
}

run(true, true);
run(true, false);
if (log.join(",") !== "a,b,b") throw new Error(log.join(","));
