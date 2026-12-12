class Counter {
    count = 1;
    add(self: number) {
        return /*[*/this.count + self/*]*/;
    }
}

if (new Counter().add(2) !== 3) throw new Error("add");

export {};
