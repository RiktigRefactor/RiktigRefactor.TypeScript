function count(a: number, /*|*/b: number) {
    return arguments.length + a + b;
}

if (count(1, 2) !== 5) throw new Error(String(count(1, 2)));
