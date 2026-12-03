export {};

const trace: string[] = [];
function next() {
    trace.push("next");
    return 1;
}

function run() {
    const /*|*/id = next();
    trace.push("between");
    return id;
}

if (run() !== 1 || trace.join() !== "next,between") throw new Error(trace.join());
