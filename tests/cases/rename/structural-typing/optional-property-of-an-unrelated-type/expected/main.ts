interface Options {
    width?: number;
    height?: number;
}

interface Box {
    w: number;
    height: number;
}

const options: Options = { height: 1 };
const box: Box = { w: 3, height: 4 };
if (box.w !== 3 || options.width !== undefined) throw new Error("width");
