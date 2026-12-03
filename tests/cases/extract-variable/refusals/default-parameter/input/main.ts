let calls = 0;
function make() {
    calls++;
    return calls;
}
function use(value = /*[*/make()/*]*/) {
    return value;
}

use(5);
use();

if (calls !== 1) throw new Error("default");
export {};
