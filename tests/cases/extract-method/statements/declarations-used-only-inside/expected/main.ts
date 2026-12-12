function run(trace: string[]) {
    extracted(trace);
    return trace.join();
}

function extracted(trace: string[]): void {
    const doubled = trace.length * 2;
    let label = `n=${doubled}`;
    label += "!";
    trace.push(label);
}

if (run(["a"]) !== "a,n=2!") throw new Error("run");

export {};
