function scale(kind: string, value: number) {
    switch (kind) {
        case "triple":
            const tripled = value * 3;
            return tripled + 1;
        default:
            return value;
    }
}

if (scale("triple", 2) !== 7 || scale("x", 2) !== 2) throw new Error("scale");
export {};
