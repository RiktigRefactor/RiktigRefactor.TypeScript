export {};

function label() {
    return "yes";
}

function outer(flag: boolean) {
    if (flag) {
        return label();
    }
    return "no";
}

if (outer(true) !== "yes" || outer(false) !== "no") throw new Error("wrong");
