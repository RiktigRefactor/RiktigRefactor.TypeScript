export {};

const log: string[] = [];
function run(flag: boolean) {
    if (!flag /* really */) {
        return;
    }
    log.push("a");
}

run(true);
if (log.join(",") !== "a") throw new Error(log.join(","));
