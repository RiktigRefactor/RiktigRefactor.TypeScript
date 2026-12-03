const trace: string[] = [];
function compute() {
    trace.push("compute");
    return 1;
}
function callCount() {
    return trace.length;
}
const run = function () {
    const result = compute();
    return result;
};

if (callCount() !== 0) throw new Error("not yet");
run();
if (callCount() !== 1) throw new Error("once");
export {};
