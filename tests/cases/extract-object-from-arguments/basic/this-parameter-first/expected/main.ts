interface Pair {
    readonly first: string;
    readonly second: string;
}

function join(this: void, { first, second }: Pair, third: string) {
    return first + second + third;
}

const joined = join({ first: "a", second: "b" }, "c");
if (joined !== "abc") throw new Error(joined);
