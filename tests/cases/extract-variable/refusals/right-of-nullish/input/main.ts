const trace: string[] = [];
function fallbackValue() {
    trace.push("fallback");
    return 1;
}
const given: number | undefined = 5;

const value = given ?? /*[*/fallbackValue()/*]*/;

if (value !== 5 || trace.length !== 0) throw new Error("nullish");
export {};
