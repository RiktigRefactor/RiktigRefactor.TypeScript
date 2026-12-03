let calls = 0;
function next() {
    calls++;
    return calls;
}
let result = "";

if (/*[*/next()/*]*/ > 0) {
    result = "positive";
}

if (result !== "positive" || calls !== 1) throw new Error("if");
export {};
