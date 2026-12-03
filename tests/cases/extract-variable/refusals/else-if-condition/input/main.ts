const trace: string[] = [];
function test(label: string, result: boolean) {
    trace.push(label);
    return result;
}
let chosen = "";

if (test("first", false)) {
    chosen = "first";
} else if (/*[*/test("second", true)/*]*/) {
    chosen = "second";
}

if (chosen !== "second" || trace.join() !== "first,second") throw new Error("else-if");
export {};
