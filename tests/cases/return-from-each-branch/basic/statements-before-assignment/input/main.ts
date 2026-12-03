export {};

const trace: string[] = [];

function run(flag: boolean) {
    let out: string;
    if (flag) {
        trace.push("a");
        out = "A";
    } else {
        trace.push("b");
        trace.push("c");
        out = "B";
    }
    return /*|*/out;
}

if (run(true) !== "A" || run(false) !== "B" || trace.join() !== "a,b,c") throw new Error(trace.join());
