class Point {
    x = 1;
}

function make() {
    const point = new (extracted())();
    return point.x;
}

function extracted(): typeof Point {
    return Point;
}

if (make() !== 1) throw new Error("make");

export {};
