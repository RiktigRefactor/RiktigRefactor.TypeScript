class Counter {
    count = 3;
    read() {
        return this.count;
    }
}

function readFrom(counter: Counter) {
    return (/*[*/counter.read/*]*/ as () => number)();
}

if (readFrom(new Counter()) !== 3) throw new Error("read");

export {};
