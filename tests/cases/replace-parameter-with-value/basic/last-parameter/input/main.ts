function pad(text: string, /*|*/width: number) {
    return text + " ".repeat(width - text.length);
}

if (pad("ab", 4) !== "ab  ") throw new Error(pad("ab", 4));
