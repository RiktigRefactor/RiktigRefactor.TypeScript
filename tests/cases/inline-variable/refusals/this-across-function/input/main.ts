export {};

class Counter {
    count = 5;
    reader() {
        const /*|*/self = this;
        return function (this: { count: number }) {
            return self.count;
        };
    }
}

if (new Counter().reader().call({ count: 1 }) !== 5) throw new Error("reader");
