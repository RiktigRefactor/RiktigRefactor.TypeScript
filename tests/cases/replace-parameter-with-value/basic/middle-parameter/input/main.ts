function join(first: string, /*|*/separator: string, last: string) {
    return first + separator + last;
}

if (join("a", "-", "b") !== "a-b") throw new Error(join("a", "-", "b"));
if (join("x", "-", "y") !== "x-y") throw new Error(join("x", "-", "y"));
