const trace: string[] = [];
function note() {
    trace.push("note");
    return 2;
}

function f(/*|*/b: number) {
    trace.push("f");
    return b;
}

f(note());
if (trace.join() !== "note,f") throw new Error(trace.join());
