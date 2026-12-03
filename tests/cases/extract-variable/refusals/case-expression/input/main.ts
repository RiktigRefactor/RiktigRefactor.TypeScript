let calls = 0;
function label() {
    calls++;
    return "a";
}
let result = 0;

switch ("a") {
    case /*[*/label()/*]*/:
        result = 1;
        break;
}

if (result !== 1 || calls !== 1) throw new Error("case");
export {};
