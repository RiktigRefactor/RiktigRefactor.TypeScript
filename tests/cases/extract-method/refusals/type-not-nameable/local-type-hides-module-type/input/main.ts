interface Point {
    x: number;
}

export function run(n: number) {
    interface Point {
        y: number;
    }
    const point: Point = { y: n };
    return /*[*/point.y * 2/*]*/;
}

const origin: Point = { x: 0 };
if (run(2) !== 4 || origin.x !== 0) throw new Error("run");
