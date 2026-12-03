export {};

function pick(flag: boolean) {
    /*|*/if (flag) {
        return "yes";
    } // otherwise
    else {
        return "no";
    }
}

if (pick(true) !== "yes") throw new Error("wrong");
