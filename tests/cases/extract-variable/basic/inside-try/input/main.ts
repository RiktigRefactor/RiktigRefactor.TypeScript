function parse(json: string) {
    return JSON.parse(json);
}
function attempt(text: string) {
    try {
        return parse(/*[*/text.trim()/*]*/).value;
    } catch {
        return "bad";
    }
}

if (attempt(' {"value":1} ') !== 1 || attempt("{") !== "bad") throw new Error("attempt");
export {};
