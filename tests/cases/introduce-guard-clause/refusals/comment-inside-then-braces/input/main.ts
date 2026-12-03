export {};

const log: string[] = [];
function run(flag: boolean) {
    /*|*/if (flag) {
        // only when flagged
        log.push("a");
    }
}

run(true);
if (log.join(",") !== "a") throw new Error(log.join(","));
