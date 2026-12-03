const FLOOR = -10;

function floor(value: number) {
    return Math.max(value, FLOOR);
}

if (floor(-50) !== -10 || floor(3) !== 3) throw new Error("floor");
export {};
