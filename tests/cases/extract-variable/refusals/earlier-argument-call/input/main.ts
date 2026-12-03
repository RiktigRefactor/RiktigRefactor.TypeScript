const trace: string[] = [];
function step(label: string) {
    trace.push(label);
    return label;
}
function both(a: string, b: string) {
    return a + b;
}

const joined = both(step("a"), /*[*/step("b")/*]*/);

if (joined !== "ab" || trace.join() !== "a,b") throw new Error(trace.join());
export {};
