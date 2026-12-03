function length(x: string | number) {
    if (typeof x === /*[*/"string"/*]*/) return x.length;
    return 0;
}

if (length("abc") !== 3 || length(4) !== 0) throw new Error("length");
export {};
