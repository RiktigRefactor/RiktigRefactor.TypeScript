export {};

function pick(flag: boolean) {
    if (flag) {
        return "yes";
    } /*|*/else {
        return "no";
    }
}

if (pick(true) !== "yes" || pick(false) !== "no") throw new Error("wrong");
