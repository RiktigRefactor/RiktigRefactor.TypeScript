function join/*|*/(this: void, first: string, second: string) {
    return first + second;
}

const joined = join("a", "b");
if (joined !== "ab") throw new Error(joined);
