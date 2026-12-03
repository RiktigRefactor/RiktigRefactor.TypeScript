const ENABLED = true;

function pick(flag: boolean | null) {
    return flag === ENABLED ? "yes" : "no";
}

if (pick(true) !== "yes" || pick(null) !== "no") throw new Error("pick");
export {};
