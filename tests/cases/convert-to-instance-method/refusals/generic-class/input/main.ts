class Box<T = number> {
    constructor(readonly value: T) {}
}

function /*|*/unwrap(box: Box): number {
    return box.value;
}

if (unwrap(new Box(5)) !== 5) throw new Error("unwrap");
