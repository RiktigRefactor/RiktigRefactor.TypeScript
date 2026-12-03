function pick(a: string, b: string, /*|*/first: boolean) {
    return first ? a : b;
}

if (pick("x", "y", true) !== "x") throw new Error("x");
