export {};

interface Tail {
    readonly b: string;
    readonly c: string;
}

function join(a: string, { b, c }: Tail, d: string): string {
    return [a, b, c, d].join("-");
}

if (join("1", { b: "2", c: "3" }, "4") !== "1-2-3-4") throw new Error(join("1", { b: "2", c: "3" }, "4"));
