class Counter {
    static count = 0;
    static next(step: number) {
        Counter.#nextId(this, step);
        return this.count;
    }

    static #nextId(self: typeof Counter, step: number): void {
        self.count += step;
    }
}

if (Counter.next(2) !== 2 || Counter.next(3) !== 5) throw new Error("next");

export {};
