class Counter {
    count = 0;
    constructor(start: number) {
        Counter.#extracted(this, start);
    }

    static #extracted(self: Counter, start: number): void {
        if (start < 0) return;
        self.count = start;
    }
}

if (new Counter(-1).count !== 0 || new Counter(3).count !== 3) throw new Error("count");

export {};
