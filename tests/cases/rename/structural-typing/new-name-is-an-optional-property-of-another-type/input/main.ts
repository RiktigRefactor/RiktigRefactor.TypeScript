interface Options {
    width?: number;
    height?: number;
}

interface Box {
    /*|*/depth: number;
    height: number;
}

function area(options: Options): number {
    return (options.width ?? 1) * (options.height ?? 0);
}

const box: Box = { depth: 3, height: 4 };
if (area(box) !== 4) throw new Error("area");
