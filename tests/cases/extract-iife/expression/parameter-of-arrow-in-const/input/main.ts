const twice = (value: number) => {
    return /*[*/value * 2/*]*/;
};

if (twice(4) !== 8) throw new Error("twice");
