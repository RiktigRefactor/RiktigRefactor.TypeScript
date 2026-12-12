function last(trace: string[]) {
    const value = (extracted(trace));
    return value;
}

function extracted(trace: string[]): number {
    return trace.push("a"), trace.length;
}

const trace: string[] = [];
if (last(trace) !== 1 || trace.join() !== "a") throw new Error(trace.join());

export {};
