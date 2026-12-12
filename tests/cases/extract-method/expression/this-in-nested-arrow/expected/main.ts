class Scaler {
    factor = 2;
    apply(values: number[]) {
        return Scaler.#extracted(this, values);
    }

    static #extracted(self: Scaler, values: number[]): number[] {
        return values.map((value) => value * self.factor);
    }
}

if (new Scaler().apply([3]).join() !== "6") throw new Error("apply");

export {};
