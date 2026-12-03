function scaled(value: number) {
    let factor: number = 10;
    return value * factor;
}

const total = scaled(1) + scaled(2) + scaled(3);
if (total !== 60) throw new Error(String(total));
