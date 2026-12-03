let calls = 0;
function compute() {
    calls++;
    return 1;
}
const run = () => /*[*/compute()/*]*/;

run();
run();

if (calls !== 2) throw new Error("arrow");
export {};
