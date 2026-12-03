interface Point {
    x: number;
}
function compute(value: number) {
    const point: Point = { x: 1 };
    return point.x + /*[*/value * 2/*]*/;
}

if (compute(2) !== 5) throw new Error("compute");
export {};
