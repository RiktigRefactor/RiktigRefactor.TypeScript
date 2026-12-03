export {};

function area(w: number, h: number) {
    return w * h;
}

if (area(2, 3) !== 6 || area(1, 1) !== 1) throw new Error("wrong");
