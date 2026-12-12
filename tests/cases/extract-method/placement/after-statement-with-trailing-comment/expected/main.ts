export const twice = (value: number) => {
    return doubled(value);
}; // twice

function doubled(value: number): number {
    return value * 2;
}

// next
export const untouched = 1;

if (twice(4) !== 8) throw new Error("twice");
