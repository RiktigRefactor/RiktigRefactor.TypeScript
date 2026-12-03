function strictLength(text: string) {
    "use strict";
    let prefix: string = "ab";
    return prefix.length + text.length;
}

if (strictLength("cde") !== 5) throw new Error(String(strictLength("cde")));
