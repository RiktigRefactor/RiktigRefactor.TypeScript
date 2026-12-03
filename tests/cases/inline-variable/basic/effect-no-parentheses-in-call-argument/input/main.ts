export {};

function makePoint() {
    return { x: 4 };
}

function describe(point: { x: number }) {
    return "x=" + point.x;
}

function run() {
    const /*|*/point = makePoint();
    return describe(point);
}

if (run() !== "x=4") throw new Error(run());
