function scale(kind: string, value: number) {
    switch (kind) {
        case "triple":
            return /*[*/value * 3/*]*/ + 1;
        default:
            return value;
    }
}

if (scale("triple", 2) !== 7 || scale("x", 2) !== 2) throw new Error("scale");
export {};
