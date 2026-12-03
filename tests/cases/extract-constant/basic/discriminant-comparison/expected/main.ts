const CIRCLE = "circle";

type Shape = { kind: "circle"; r: number } | { kind: "square"; side: number };
function size(shape: Shape) {
    if (shape.kind === CIRCLE) return shape.r;
    return shape.side;
}

if (size({ kind: "circle", r: 2 }) !== 2 || size({ kind: "square", side: 3 }) !== 3) throw new Error("size");
export {};
