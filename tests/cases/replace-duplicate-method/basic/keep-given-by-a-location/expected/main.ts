function half(value: number) {
    return value / 2;
}

if (half(10) + half(4) !== 7) throw new Error("wrong halves");
