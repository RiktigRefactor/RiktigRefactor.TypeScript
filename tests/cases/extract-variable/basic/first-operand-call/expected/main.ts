const trace: string[] = [];
function step(label: string) {
    trace.push(label);
    return label;
}

const first = step("a");
const joined = first + step("b");

if (joined !== "ab" || trace.join() !== "a,b") throw new Error(trace.join());
export {};
