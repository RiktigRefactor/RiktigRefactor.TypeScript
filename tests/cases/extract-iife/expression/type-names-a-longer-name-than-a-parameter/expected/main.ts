class Shape$ {
    static title = "shape";
}

export function describe(Shape: string, kind: typeof Shape$) {
    return ((Shape: string, kind: typeof Shape$): string => Shape + kind.title)(Shape, kind);
}

if (describe("a ", Shape$) !== "a shape") throw new Error("describe");
