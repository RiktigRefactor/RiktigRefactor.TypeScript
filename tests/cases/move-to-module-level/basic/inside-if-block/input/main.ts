export {};

function outer(flag: boolean) {
    if (flag) {
        function /*|*/label() {
            return "yes";
        }
        return label();
    }
    return "no";
}

if (outer(true) !== "yes" || outer(false) !== "no") throw new Error("wrong");
