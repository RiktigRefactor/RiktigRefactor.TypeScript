const trace: string[] = [];
function load() {
    trace.push("load");
    return 40;
}

const sum = load();
const answer = 2 + sum;

if (answer !== 42 || trace.join() !== "load") throw new Error("answer");
export {};
