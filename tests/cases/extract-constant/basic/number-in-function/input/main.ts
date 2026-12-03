export function clamp(value: number) {
    return Math.min(value, /*[*/100/*]*/);
}

if (clamp(250) !== 100 || clamp(5) !== 5) throw new Error("clamp");
