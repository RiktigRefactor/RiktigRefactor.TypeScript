export {};

const trace: string[] = [];
const withGetter = {
    get value() {
        trace.push("getter");
        return 1;
    },
};

function run() {
    let /*|*/copy = { ...withGetter };
    return trace.join();
}

if (run() !== "getter") throw new Error(run());
