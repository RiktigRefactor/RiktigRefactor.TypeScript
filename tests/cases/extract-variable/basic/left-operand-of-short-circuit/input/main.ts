const trace: string[] = [];
function find() {
    trace.push("find");
    return false;
}
function report() {
    trace.push("report");
    return true;
}

const ok = /*[*/find()/*]*/ && report();

if (ok || trace.join() !== "find") throw new Error(trace.join());
export {};
