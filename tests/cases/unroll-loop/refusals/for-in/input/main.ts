export {};
let keys = "";
/*|*/for (const key in { a: 1, b: 2 }) {
    keys += key;
}
if (keys !== "ab") throw new Error(keys);
