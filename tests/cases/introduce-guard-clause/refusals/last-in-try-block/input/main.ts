export {};

const log: string[] = [];
function run(flag: boolean) {
    try {
        /*|*/if (flag) {
            log.push("a");
        }
    } finally {
        log.push("f");
    }
}

run(true);
if (log.join(",") !== "a,f") throw new Error(log.join(","));
