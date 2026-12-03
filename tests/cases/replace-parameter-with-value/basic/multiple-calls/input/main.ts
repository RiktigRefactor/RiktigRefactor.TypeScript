function scaled(value: number, /*|*/factor: number) {
    return value * factor;
}

const total = scaled(1, 10) + scaled(2, 10) + scaled(3, 10);
if (total !== 60) throw new Error(String(total));
