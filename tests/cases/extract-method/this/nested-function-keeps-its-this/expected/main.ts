class Reader {
    offset = 10;
    read(first: { value: number }) {
        return Reader.#firstValue(this, first);
    }

    static #firstValue(self: Reader, first: { value: number; }): number {
        return function (this: { value: number }) {
            return this.value;
        }.call(first) + self.offset;
    }
}

if (new Reader().read({ value: 1 }) !== 11) throw new Error("read");

export {};
