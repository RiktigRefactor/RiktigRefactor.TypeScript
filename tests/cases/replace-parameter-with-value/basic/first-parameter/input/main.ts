function area(/*|*/scale: number, width: number, height: number) {
    return scale * width * height;
}

if (area(2, 3, 4) !== 24) throw new Error(String(area(2, 3, 4)));
if (area(2, 5, 1) !== 10) throw new Error(String(area(2, 5, 1)));
