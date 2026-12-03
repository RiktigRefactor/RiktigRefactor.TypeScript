interface Shape {
    kind: "a" | "b";
}
function describe(shape: Shape) {
    return shape.kind;
}

const result = describe(/*[*/{ kind: "a" }/*]*/);

if (result !== "a") throw new Error(result);
export {};
