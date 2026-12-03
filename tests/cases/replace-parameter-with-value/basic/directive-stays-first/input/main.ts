function strictLength(/*|*/prefix: string, text: string) {
    "use strict";
    return prefix.length + text.length;
}

if (strictLength("ab", "cde") !== 5) throw new Error(String(strictLength("ab", "cde")));
