let calls = 0;
function bump() {
    calls++;
    return calls;
}
const flag: boolean = calls === 0;

if (flag) /*[*/bump()/*]*/;

if (calls !== 1) throw new Error("body");
export {};
