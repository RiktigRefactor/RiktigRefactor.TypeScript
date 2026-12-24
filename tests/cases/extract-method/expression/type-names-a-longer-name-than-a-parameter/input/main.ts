class Shape$ {
    static title = "shape";
}

export function describe(Shape: string, kind: typeof Shape$) {
    return /*[*/Shape + kind.title/*]*/;
}

if (describe("a ", Shape$) !== "a shape") throw new Error("describe");
