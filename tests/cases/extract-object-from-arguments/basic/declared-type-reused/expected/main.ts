export {};

type Names = readonly string[];

interface JoinArgs {
    readonly items: Names;
    readonly sep: string;
}

function joinAll({ items, sep }: JoinArgs): string {
    return items.join(sep);
}

if (joinAll({ items: ["a", "b"], sep: "+" }) !== "a+b") throw new Error("types");
