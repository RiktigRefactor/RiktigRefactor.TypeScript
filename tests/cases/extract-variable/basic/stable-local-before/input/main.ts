const trace: string[] = [];
function nextId() {
    trace.push("id");
    return 7;
}
function combine(base: number) {
    return base + 1 + /*[*/nextId()/*]*/;
}

if (combine(1) !== 9 || trace.join() !== "id") throw new Error("combine");
export {};
