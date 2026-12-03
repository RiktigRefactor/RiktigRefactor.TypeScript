export {};

const trace: string[] = [];
function note(label: string): string {
    trace.push(label);
    return label;
}

function /*|*/combine(first: string, second: string): string {
    return first + second;
}

const result = combine(note("a"), note("b"));
if (result !== "ab" || trace.join() !== "a,b") throw new Error(trace.join());
