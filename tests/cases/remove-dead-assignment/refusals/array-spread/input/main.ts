export {};

const trace: string[] = [];
const iterable = {
    [Symbol.iterator]() {
        trace.push("iterated");
        return [1][Symbol.iterator]();
    },
};

function run() {
    let /*|*/copy = [...iterable];
    return trace.join();
}

if (run() !== "iterated") throw new Error(run());
