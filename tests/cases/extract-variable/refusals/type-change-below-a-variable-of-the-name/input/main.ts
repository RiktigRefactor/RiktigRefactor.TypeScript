function firstOfPair() {
    const pair: [number, string] = [2, "b"];
    return pair[0];
}

function first(items: [number, string] | (number | string)[]) {
    return items[0];
}

const one = first(/*[*/[1, "a"]/*]*/);

if (one !== 1 || firstOfPair() !== 2) throw new Error("first");
