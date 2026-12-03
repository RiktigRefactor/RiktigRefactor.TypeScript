class Counter {
    count = /*[*/0/*]*/;
}

const counter = new Counter();
counter.count++;
if (counter.count !== 1) throw new Error("counter");
export {};
