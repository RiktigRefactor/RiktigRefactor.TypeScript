function firstAbove(limit: number): number {
    let value = 0;
    /*[*/for (;;) {
        value++;
        if (value > limit) return value;
    }/*]*/
}

if (firstAbove(3) !== 4) throw new Error("firstAbove");

export {};
