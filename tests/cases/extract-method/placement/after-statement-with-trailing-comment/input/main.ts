export const twice = (value: number) => {
    return /*[*/value * 2/*]*/;
}; // twice

// next
export const untouched = 1;

if (twice(4) !== 8) throw new Error("twice");
