const trace: string[] = [];
function pick(label: string) {
    trace.push(label);
    return label;
}
const flag: boolean = trace.length === 0;

const result = flag ? pick("yes") : /*[*/pick("no")/*]*/;

if (result !== "yes" || trace.join() !== "yes") throw new Error("branch");
export {};
