export function size(value: string | number | undefined) {
    if (value !== undefined) {
        return /*[*/typeof value === "string" ? value.length : String(value).length/*]*/;
    }
    return 0;
}

if (size("abc") !== 3 || size(12) !== 2 || size(undefined) !== 0) throw new Error("size");
