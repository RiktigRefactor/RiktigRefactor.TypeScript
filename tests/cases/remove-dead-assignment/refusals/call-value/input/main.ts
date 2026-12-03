export {};

const trace: string[] = [];
function record() {
    trace.push("called");
    return 1;
}

function run() {
    let /*|*/ignored = record();
    return trace.join();
}

if (run() !== "called") throw new Error(run());
