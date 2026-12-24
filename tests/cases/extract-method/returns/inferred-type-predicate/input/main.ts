function isText(value: unknown) {
    /*[*/return typeof value === "string";/*]*/
}

const texts: string[] = [1, "a"].filter(isText);
if (texts.join() !== "a") throw new Error("texts");

export {};
