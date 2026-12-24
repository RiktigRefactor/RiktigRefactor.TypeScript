function half(value: number) {
    return value / 2;
}

function /*|*/halve(value: number) {
    return value / 2;
}

if (/*keep:|*/half(10) + halve(4) !== 7) throw new Error("wrong halves");
