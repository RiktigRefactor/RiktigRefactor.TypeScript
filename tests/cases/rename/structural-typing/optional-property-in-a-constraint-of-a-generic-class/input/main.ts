interface Options {
    width?: number;
    height: number;
}

interface Box {
    /*|*/width: number;
    height: number;
}

class Reader<Shape extends Options> {
    constructor(private readonly read: () => Shape) {}
    width(): number | undefined {
        return this.read().width;
    }
}

const box: Box = { width: 3, height: 4 };
const reader: Reader<Box> = new Reader(() => box);
if (reader.width() !== 3) throw new Error("width");
