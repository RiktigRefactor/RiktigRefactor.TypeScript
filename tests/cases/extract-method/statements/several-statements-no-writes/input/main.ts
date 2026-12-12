export function run(trace: string[], first: string, second: string) {
    /*[*/trace.push(first);
    if (second !== "") {
        trace.push(second);
    }/*]*/
    return trace.join();
}

if (run([], "a", "b") !== "a,b" || run([], "a", "") !== "a") throw new Error("run");
