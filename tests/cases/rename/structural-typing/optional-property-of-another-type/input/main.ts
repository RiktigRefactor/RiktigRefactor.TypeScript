interface Options {
    width?: number;
    height?: number;
}

interface Box {
    /*|*/width: number;
    height: number;
}

function area(options: Options): number {
    return (options.width ?? 0) * (options.height ?? 0);
}

const box: Box = { width: 3, height: 4 };
if (area(box) !== 12) throw new Error("area");
