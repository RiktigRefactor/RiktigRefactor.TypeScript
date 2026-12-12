class Counter {
    count = 1;
    next(Counter: number) {
        return /*[*/this.count + Counter/*]*/;
    }
}

if (new Counter().next(2) !== 3) throw new Error("next");

export {};
