export function double(value: number) {
    "use memo";
    return /*[*/value * 2/*]*/;
}

if (double(4) !== 8) throw new Error("double");
