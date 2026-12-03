export {};

const trace: string[] = [];
const source = {
    get value() {
        trace.push("getter");
        return 1;
    },
};

function run() {
    let /*|*/ignored = source.value;
    return trace.join();
}

if (run() !== "getter") throw new Error(run());
