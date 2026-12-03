export {};

function parse(text: string) {
    /*|*/if (text === "") {
        throw new Error("empty");
    } else {
        return text.length;
    }
}

let message = "";
try {
    parse("");
} catch (error) {
    message = (error as Error).message;
}
if (message !== "empty" || parse("abc") !== 3) throw new Error("wrong");
