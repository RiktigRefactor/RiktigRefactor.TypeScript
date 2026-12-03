export {};

const log: string[] = [];
function run(n: number, flag: boolean) {
    switch (n) {
        case 1:
            /*|*/if (flag) {
                log.push("a");
            }
    }
}

run(1, true);
if (log.join(",") !== "a") throw new Error(log.join(","));
