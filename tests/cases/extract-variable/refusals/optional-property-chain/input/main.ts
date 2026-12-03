const trace: string[] = [];
function key() {
    trace.push("key");
    return 0;
}
const list: number[] | undefined = undefined;

const first = list?.[/*[*/key()/*]*/];

if (first !== undefined || trace.length !== 0) throw new Error("optional");
export {};
