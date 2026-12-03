function pad(text: string) {
    let width: number = 4;
    return text + " ".repeat(width - text.length);
}

if (pad("ab") !== "ab  ") throw new Error(pad("ab"));
