const twice = (value: number) => {
    return ((value: number): number => value * 2)(value);
};

if (twice(4) !== 8) throw new Error("twice");
