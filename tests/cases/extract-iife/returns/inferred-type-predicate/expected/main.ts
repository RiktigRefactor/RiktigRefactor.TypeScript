function isText(value: unknown) {
    return ((value: unknown): value is string => {
        return typeof value === "string";
    })(value);
}

const texts: string[] = [1, "a"].filter(isText);
if (texts.join() !== "a") throw new Error("texts");

export {};
