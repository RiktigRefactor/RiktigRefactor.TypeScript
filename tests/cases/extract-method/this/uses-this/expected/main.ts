class Doubler {
    factor = 2;
    apply(value: number) {
        return Doubler.#scale(this, value);
    }

    static #scale(self: Doubler, value: number): number {
        return value * self.factor;
    }
}

if (new Doubler().apply(3) !== 6) throw new Error("apply");
