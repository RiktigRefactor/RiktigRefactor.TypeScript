export {};

const trace: string[] = [];
function note(label: string): number {
    trace.push(label);
    return 1;
}

function pass(value: number): number {
    trace.push("pass");
    return value;
}

function run(): number {
    return note("left") + /*|*/pass(note("argument"));
}

run();
if (trace.join() !== "left,argument,pass") throw new Error(trace.join());
