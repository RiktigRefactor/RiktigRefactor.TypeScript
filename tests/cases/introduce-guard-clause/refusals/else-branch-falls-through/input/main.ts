export {};

const log: string[] = [];
function run(flag: boolean) {
    /*|*/if (flag) {
        log.push("a");
    } else {
        log.push("b");
    }
    log.push("c");
}

run(true);
run(false);
if (log.join(",") !== "a,c,b,c") throw new Error(log.join(","));
