export {};

const trace: string[] = [];

function run(flag: boolean) {
    let out: string;
    if (flag) {
        trace.push("a");
        return "A";
    } else {
        trace.push("b");
        trace.push("c");
        return "B";
    }
}

if (run(true) !== "A" || run(false) !== "B" || trace.join() !== "a,b,c") throw new Error(trace.join());
