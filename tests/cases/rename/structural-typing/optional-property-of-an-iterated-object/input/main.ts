interface Options {
    width?: number;
    height: number;
}

interface Box {
    /*|*/width: number;
    height: number;
}

function* boxes(): Generator<Box> {
    yield { width: 3, height: 4 };
}

const all: Iterable<Options> = boxes();
for (const options of all) if (options.width !== 3) throw new Error("width");
