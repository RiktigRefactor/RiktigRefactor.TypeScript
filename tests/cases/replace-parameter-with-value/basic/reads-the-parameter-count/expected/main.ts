function scale(value: number) {
    let factor: number = 10;
    return value * factor;
}

const count: number = scale.length;
if (scale(2) !== 20 || count < 1) throw new Error("wrong");
