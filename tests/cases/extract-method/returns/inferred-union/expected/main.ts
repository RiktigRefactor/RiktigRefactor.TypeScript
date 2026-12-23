function label(value: number) {
    if (value < 0) return "negative" as const;
    return extracted(value);
}

function extracted(value: number): number | "negative" | "zero" {
    if (value === 0) return "zero" as const;
    return value;
}

const result: number | "negative" | "zero" = label(3);
if (result !== 3 || label(0) !== "zero" || label(-1) !== "negative") throw new Error("label");

export {};
