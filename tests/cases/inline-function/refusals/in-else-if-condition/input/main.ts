export {};

function positive(candidate: number): boolean {
    return candidate > 0;
}

function run(first: boolean, value: number): string {
    if (first) {
        return "first";
    } else if (/*|*/positive(value)) {
        return "positive";
    }
    return "none";
}

if (run(false, 1) !== "positive") throw new Error("run");
