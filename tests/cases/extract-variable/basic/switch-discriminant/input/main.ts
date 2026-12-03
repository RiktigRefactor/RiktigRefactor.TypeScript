let calls = 0;
function kindOf() {
    calls++;
    return "b";
}
let result = 0;

switch (/*[*/kindOf()/*]*/) {
    case "a":
        result = 1;
        break;
    case "b":
        result = 2;
        break;
}

if (result !== 2 || calls !== 1) throw new Error("switch");
export {};
