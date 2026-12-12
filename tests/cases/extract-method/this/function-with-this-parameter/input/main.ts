interface Counter {
    count: number;
}

function bump(this: Counter, step: number) {
    return /*[*/this.count + step/*]*/;
}

if (bump.call({ count: 2 }, 3) !== 5) throw new Error("bump");

export {};
