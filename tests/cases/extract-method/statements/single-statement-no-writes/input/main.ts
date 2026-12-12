export function run(trace: string[], entry: string) {
    /*[*/trace.push(entry.toUpperCase());/*]*/
    return trace.join();
}

if (run(["a"], "b") !== "a,B") throw new Error("run");
