function offset(value: number) {
    let delta: number = -3;
    return value + delta;
}

if (offset(10) !== 7) throw new Error(String(offset(10)));
if (offset(1) !== -2) throw new Error(String(offset(1)));
