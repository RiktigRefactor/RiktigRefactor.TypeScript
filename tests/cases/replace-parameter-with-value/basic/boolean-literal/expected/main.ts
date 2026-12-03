function pick(a: string, b: string) {
    let first: boolean = true;
    return first ? a : b;
}

if (pick("x", "y") !== "x") throw new Error("x");
