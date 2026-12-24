function scale(value: number, /*|*/factor: number) {
    return value * factor;
}

const count: number = scale.length;
if (scale(2, 10) !== 20 || count < 1) throw new Error("wrong");
