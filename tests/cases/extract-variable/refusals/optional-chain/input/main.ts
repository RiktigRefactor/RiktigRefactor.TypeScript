const trace: string[] = [];
function arg() {
    trace.push("arg");
    return 1;
}
function nothing(): ((n: number) => number) | undefined {
    return undefined;
}

const result = nothing()?.(/*[*/arg()/*]*/);

if (result !== undefined || trace.length !== 0) throw new Error("optional");
export {};
