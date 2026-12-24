export function area(width: number, height: number) {
    const scaled = width * 2;
    /*[*/return scaled * height;/*]*/
}

if (area(2, 3) !== 12) throw new Error("area");
