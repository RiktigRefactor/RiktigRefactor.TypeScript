const trace: string[] = [];
function find() {
    trace.push("find");
    return false;
}
function report() {
    trace.push("report");
    return true;
}

const found = find();
const ok = found && report();

if (ok || trace.join() !== "find") throw new Error(trace.join());
export {};
