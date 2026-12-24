class Counter {
    count = 0;
    constructor(start: number) {
        /*[*/if (start < 0) return;
        this.count = start;/*]*/
    }
}

if (new Counter(-1).count !== 0 || new Counter(3).count !== 3) throw new Error("count");

export {};
