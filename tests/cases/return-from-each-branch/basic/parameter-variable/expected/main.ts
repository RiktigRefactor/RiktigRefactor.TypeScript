export {};

function normalize(text: string, upper: boolean) {
    if (upper) {
        return text.toUpperCase();
    } else {
        return text.toLowerCase();
    }
}

if (normalize("aB", true) !== "AB" || normalize("aB", false) !== "ab") throw new Error("wrong");
