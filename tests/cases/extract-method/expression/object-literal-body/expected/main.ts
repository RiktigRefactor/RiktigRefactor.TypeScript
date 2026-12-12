function point(x: number) {
    const value = extracted(x);
    return value;
}

function extracted(x: number): { x: number; y: number; } {
    return { x, y: x * 2 };
}

if (point(2).y !== 4) throw new Error("point");

export {};
