function twice(factor: number, value: number) {
    return /*|*/factor * value;
}

if (twice(2, 5) !== 10) throw new Error(String(twice(2, 5)));
