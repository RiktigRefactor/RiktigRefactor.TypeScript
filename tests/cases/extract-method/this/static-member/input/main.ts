class Counter {
    static count = 0;
    static next(step: number) {
        /*[*/this.count += step;/*]*/
        return this.count;
    }
}

if (Counter.next(2) !== 2 || Counter.next(3) !== 5) throw new Error("next");

export {};
