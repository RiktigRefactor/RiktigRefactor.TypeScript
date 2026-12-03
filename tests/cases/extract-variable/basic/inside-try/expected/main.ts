function parse(json: string) {
    return JSON.parse(json);
}
function attempt(text: string) {
    try {
        const parsed = text.trim();
        return parse(parsed).value;
    } catch {
        return "bad";
    }
}

if (attempt(' {"value":1} ') !== 1 || attempt("{") !== "bad") throw new Error("attempt");
export {};
