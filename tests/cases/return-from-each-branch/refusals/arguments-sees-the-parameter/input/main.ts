let read: () => unknown = () => undefined;

function run(value: number, flag: boolean) {
    read = () => arguments[0];
    if (flag) {
        value = 5;
    } else {
        value = 6;
    }
    return /*|*/value;
}

if (run(1, true) !== 5 || read() !== 1) throw new Error("run");
