/// <reference lib="esnext.disposable" />
export {};

const log: string[] = [];
const resource = () => ({ [Symbol.dispose]: () => log.push("disposed") });

function open(): number {
    using held = resource();
    return 1;
}

function run(): void {
    const value = /*|*/open();
    log.push("after " + value);
}

run();
if (log.join(",") !== "disposed,after 1") throw new Error(log.join(","));
