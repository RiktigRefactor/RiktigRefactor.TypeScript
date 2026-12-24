interface Options {
    width?: number;
    height?: number;
}

interface Box {
    /*|*/width: number;
    height: number;
}

const options: Options = { height: 1 };
const box: Box = { width: 3, height: 4 };
if (box.width !== 3 || options.width !== undefined) throw new Error("width");
