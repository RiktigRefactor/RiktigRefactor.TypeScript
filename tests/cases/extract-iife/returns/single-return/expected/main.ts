export function area(width: number, height: number) {
    const scaled = width * 2;
    return ((scaled: number, height: number): number => {
        return scaled * height;
    })(scaled, height);
}

if (area(2, 3) !== 12) throw new Error("area");
