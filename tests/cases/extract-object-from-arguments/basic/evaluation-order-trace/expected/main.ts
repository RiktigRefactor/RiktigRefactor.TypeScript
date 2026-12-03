export {};

const trace: string[] = [];
function note(label: string): string {
    trace.push(label);
    return label;
}

interface QuoteLine {
    readonly first: string;
    readonly second: string;
}

function combine({ first, second }: QuoteLine): string {
    return first + second;
}

const result = combine({ first: note("a"), second: note("b") });
if (result !== "ab" || trace.join() !== "a,b") throw new Error(trace.join());
