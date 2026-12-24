export function area(width: number, height: number) {
    const scaled = width * 2;
    return extracted(scaled, height);
}

function extracted(scaled: number, height: number): number {
    return scaled * height;
}

if (area(2, 3) !== 12) throw new Error("area");
