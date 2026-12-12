export class Counter {
    value = 1;
    add(step: number) {
        Counter.#grow(this, step);
        return this.value;
    }

    static #grow(self: Counter, step: number): void {
        self.value += step;
        self.value *= 2;
    }
}

if (new Counter().add(1) !== 4) throw new Error("add");
