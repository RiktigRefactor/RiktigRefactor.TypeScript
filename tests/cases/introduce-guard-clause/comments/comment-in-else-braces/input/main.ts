export {};

function pick(flag: boolean) {
    /*|*/if (flag) {
        return "yes";
    } else {
        // fallback
        return "no";
    }
}

if (pick(true) !== "yes") throw new Error("wrong");
