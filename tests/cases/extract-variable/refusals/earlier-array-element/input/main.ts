const trace: string[] = [];
function step(label: string) {
    trace.push(label);
    return label;
}

const list = [step("a"), /*[*/step("b")/*]*/];

if (list.join() !== "a,b" || trace.join() !== "a,b") throw new Error(trace.join());
export {};
