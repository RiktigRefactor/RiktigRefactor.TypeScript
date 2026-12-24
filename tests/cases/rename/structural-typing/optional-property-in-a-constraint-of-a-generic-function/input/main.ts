interface Options {
    width?: number;
    height: number;
}

interface Box {
    /*|*/width: number;
    height: number;
}

function widthOf<Shape extends Options>(shape: Shape): number | undefined {
    return shape.width;
}

const box: Box = { width: 3, height: 4 };
if (widthOf(box) !== 3) throw new Error("width");
