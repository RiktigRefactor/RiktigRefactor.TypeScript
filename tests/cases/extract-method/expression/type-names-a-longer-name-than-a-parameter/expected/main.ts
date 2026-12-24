class Shape$ {
    static title = "shape";
}

export function describe(Shape: string, kind: typeof Shape$) {
    return extracted(Shape, kind);
}

function extracted(Shape: string, kind: typeof Shape$): string {
    return Shape + kind.title;
}

if (describe("a ", Shape$) !== "a shape") throw new Error("describe");
