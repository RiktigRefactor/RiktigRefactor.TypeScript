const trace: string[] = [];
function step(label: string) {
    trace.push(label);
    return label;
}

const record = { a: step("a"), b: /*[*/step("b")/*]*/ };

if (record.a + record.b !== "ab" || trace.join() !== "a,b") throw new Error(trace.join());
export {};
