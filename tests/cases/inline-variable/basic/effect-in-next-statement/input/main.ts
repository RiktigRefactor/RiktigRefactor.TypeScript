export {};

const trace: string[] = [];
function next(): number {
    trace.push("next");
    return trace.length;
}

function run() {
    const /*|*/id = next();
    const shifted = id + 10;
    trace.push("after");
    return shifted;
}

if (run() !== 11 || trace.join() !== "next,after") throw new Error(trace.join());
