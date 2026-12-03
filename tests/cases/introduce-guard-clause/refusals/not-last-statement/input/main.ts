export {};

const log: string[] = [];
function run(flag: boolean) {
    /*|*/if (flag) {
        log.push("a");
    }
    log.push("b");
}

run(true);
if (log.join(",") !== "a,b") throw new Error(log.join(","));
