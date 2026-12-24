/// <reference lib="esnext.disposable" />
export {};

const log: string[] = [];
const resource = () => ({ [Symbol.dispose]: () => log.push("disposed") });

function run(flag: boolean): void {
    /*|*/if (flag) {
        using held = resource();
        log.push("a");
    }
}

run(true);
if (log.join(",") !== "a,disposed") throw new Error(log.join(","));
