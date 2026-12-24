function isText(value: unknown) {
    return extracted(value);
}

function extracted(value: unknown): value is string {
    return typeof value === "string";
}

const texts: string[] = [1, "a"].filter(isText);
if (texts.join() !== "a") throw new Error("texts");

export {};
