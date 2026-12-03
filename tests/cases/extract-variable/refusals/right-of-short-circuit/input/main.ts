const trace: string[] = [];
function never() {
    trace.push("never");
    return true;
}

const ok = false && /*[*/never()/*]*/;

if (ok || trace.length !== 0) throw new Error("short-circuit");
export {};
