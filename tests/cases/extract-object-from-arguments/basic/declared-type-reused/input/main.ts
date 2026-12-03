export {};

type Names = readonly string[];

function /*|*/joinAll(items: Names, sep: string): string {
    return items.join(sep);
}

if (joinAll(["a", "b"], "+") !== "a+b") throw new Error("types");
