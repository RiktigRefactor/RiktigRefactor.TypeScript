function twice(value: number) {
    let factor: number = 2;
    return factor * value;
}

if (twice(5) !== 10) throw new Error(String(twice(5)));
