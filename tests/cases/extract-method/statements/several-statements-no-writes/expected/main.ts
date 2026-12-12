export function run(trace: string[], first: string, second: string) {
    recordBoth(trace, first, second);
    return trace.join();
}

function recordBoth(trace: string[], first: string, second: string): void {
    trace.push(first);
    if (second !== "") {
        trace.push(second);
    }
}

if (run([], "a", "b") !== "a,b" || run([], "a", "") !== "a") throw new Error("run");
