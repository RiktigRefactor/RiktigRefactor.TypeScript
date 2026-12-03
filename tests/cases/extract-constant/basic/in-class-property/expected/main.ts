const START = 0;

class Counter {
    count = START;
}

const counter = new Counter();
counter.count++;
if (counter.count !== 1) throw new Error("counter");
export {};
