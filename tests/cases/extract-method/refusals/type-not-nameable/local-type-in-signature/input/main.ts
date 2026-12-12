export function run(n: number) {
    interface Point {
        x: number;
    }
    const point: Point = { x: n };
    return /*[*/point.x * 2/*]*/;
}

if (run(2) !== 4) throw new Error("run");
