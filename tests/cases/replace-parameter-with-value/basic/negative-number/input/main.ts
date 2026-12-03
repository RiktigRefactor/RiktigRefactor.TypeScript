function offset(value: number, /*|*/delta: number) {
    return value + delta;
}

if (offset(10, -3) !== 7) throw new Error(String(offset(10, -3)));
if (offset(1, -3) !== -2) throw new Error(String(offset(1, -3)));
