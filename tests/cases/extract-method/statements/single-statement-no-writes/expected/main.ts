export function run(trace: string[], entry: string) {
    record(trace, entry);
    return trace.join();
}

function record(trace: string[], entry: string): void {
    trace.push(entry.toUpperCase());
}

if (run(["a"], "b") !== "a,B") throw new Error("run");
