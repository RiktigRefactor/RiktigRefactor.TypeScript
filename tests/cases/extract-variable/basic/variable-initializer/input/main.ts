const trace: string[] = [];
function load() {
    trace.push("load");
    return 40;
}

const answer = 2 + /*[*/load()/*]*/;

if (answer !== 42 || trace.join() !== "load") throw new Error("answer");
export {};
