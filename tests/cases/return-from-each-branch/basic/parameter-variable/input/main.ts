export {};

function normalize(text: string, upper: boolean) {
    if (upper) {
        text = text.toUpperCase();
    } else {
        text = text.toLowerCase();
    }
    return /*|*/text;
}

if (normalize("aB", true) !== "AB" || normalize("aB", false) !== "ab") throw new Error("wrong");
