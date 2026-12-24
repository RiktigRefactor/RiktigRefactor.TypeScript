/// <reference lib="esnext.disposable" />
export {};

const log: string[] = [];
const held = { [Symbol.dispose]: () => log.push("disposed") };

function run(): void {
    using /*|*/unused = held;
    log.push("a");
}

run();
if (log.join(",") !== "a,disposed") throw new Error(log.join(","));
