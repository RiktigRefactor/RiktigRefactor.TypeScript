export {};
let text = "";
/*|*/for (const word of ["a", 'b', "c"]) {
    text += word + "-";
}
if (text !== "a-b-c-") throw new Error(text);
