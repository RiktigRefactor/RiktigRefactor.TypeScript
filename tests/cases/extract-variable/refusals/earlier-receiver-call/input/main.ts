const trace: string[] = [];
function receiver() {
    trace.push("receiver");
    return { take(value: string) { return value; } };
}
function argument() {
    trace.push("argument");
    return "x";
}

const result = receiver().take(/*[*/argument()/*]*/);

if (result !== "x" || trace.join() !== "receiver,argument") throw new Error(trace.join());
export {};
