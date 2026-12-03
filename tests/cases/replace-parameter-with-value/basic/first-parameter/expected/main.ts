function area(width: number, height: number) {
    let scale: number = 2;
    return scale * width * height;
}

if (area(3, 4) !== 24) throw new Error(String(area(3, 4)));
if (area(5, 1) !== 10) throw new Error(String(area(5, 1)));
