function find(values: number[]): number {
    for (const value of values) {
        /*[*/if (value > 0) return value;
        continue;/*]*/
    }
    return 0;
}

if (find([-1, 2]) !== 2) throw new Error("find");

export {};
