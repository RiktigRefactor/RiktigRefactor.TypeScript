export {};

const trace: string[] = [];
function note(label: string): number {
    trace.push(label);
    return trace.length;
}

function pair(first: number, second: number): string {
    trace.push("body");
    return first + ":" + second;
}

function run(): string {
    return /*|*/pair(note("one"), note("two"));
}

if (run() !== "1:2" || trace.join() !== "one,two,body") throw new Error(trace.join());
