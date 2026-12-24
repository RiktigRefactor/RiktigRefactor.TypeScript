function pick(numeric: boolean): number | string {
    return ((numeric: boolean): number | string => {
        if (numeric) return 1;
        return "one";
    })(numeric);
}

if (pick(true) !== 1 || pick(false) !== "one") throw new Error("pick");

export {};
