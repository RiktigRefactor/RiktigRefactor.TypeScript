/// <reference lib="esnext.disposable" />
export {};

const log: string[] = [];
const held = { [Symbol.dispose]: () => log.push("disposed") };

function run(flag: boolean): number {
    let value: number;
    if (flag) {
        using resource = held;
        value = 1;
    } else {
        value = 2;
    }
    return /*|*/value;
}

if (run(true) + run(false) !== 3 || log.length !== 1) throw new Error(log.join(","));
