interface Options {
    width?: number;
    height: number;
}

interface Box {
    /*|*/width: number;
    height: number;
}

function widths(all: { options: Options }[]): number {
    return all.reduce((sum, each) => sum + (each.options.width ?? 0), 0);
}

const box: Box = { width: 3, height: 4 };
if (widths([{ options: box }]) !== 3) throw new Error("widths");
