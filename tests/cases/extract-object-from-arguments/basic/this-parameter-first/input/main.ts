function join/*|*/(this: void, first: string, second: string, third: string) {
    return first + second + third;
}

const joined = join("a", "b", "c");
if (joined !== "abc") throw new Error(joined);
