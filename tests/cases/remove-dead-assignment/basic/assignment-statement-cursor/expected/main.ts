export {};

let trace: number[] = [];

function run() {
    let scratch: number;
    scratch = 1;
    trace.push(1);
    return trace;
}

if (run().join() !== "1") throw new Error(run().join());
