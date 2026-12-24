interface Size {
    readonly width: number;
    readonly height: number;
}

function area({ width, height }: Size) {
    return width * height;
}

const count: number = area.length;
if (area({ width: 2, height: 3 }) !== 6 || count < 1) throw new Error("wrong");
