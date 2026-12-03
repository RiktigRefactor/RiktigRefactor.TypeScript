const LIMIT = 100;

export function clamp(value: number) {
    return Math.min(value, LIMIT);
}

if (clamp(250) !== 100 || clamp(5) !== 5) throw new Error("clamp");
