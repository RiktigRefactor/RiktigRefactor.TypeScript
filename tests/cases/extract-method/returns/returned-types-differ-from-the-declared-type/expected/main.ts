function pick(numeric: boolean): number | string {
    return extracted(numeric);
}

function extracted(numeric: boolean): number | string {
    if (numeric) return 1;
    return "one";
}

if (pick(true) !== 1 || pick(false) !== "one") throw new Error("pick");

export {};
