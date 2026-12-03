const trace: string[] = [];
function nextId() {
    trace.push("id");
    return 7;
}
function combine(base: number) {
    const offset = nextId();
    return base + 1 + offset;
}

if (combine(1) !== 9 || trace.join() !== "id") throw new Error("combine");
export {};
