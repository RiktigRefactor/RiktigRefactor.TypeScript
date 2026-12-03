export {};

function area(w: number, h: number) {
    return w * h;
}

function /*|*/rectangle(w: number, h: number) {
    // multiply
    return w *   h;
}

if (rectangle(2, 3) !== 6 || area(1, 1) !== 1) throw new Error("wrong");
