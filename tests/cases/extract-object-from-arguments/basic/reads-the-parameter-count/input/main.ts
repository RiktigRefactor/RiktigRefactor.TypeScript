function /*|*/area(width: number, height: number) {
    return width * height;
}

const count: number = area.length;
if (area(2, 3) !== 6 || count < 1) throw new Error("wrong");
