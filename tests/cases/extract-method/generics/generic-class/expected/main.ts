class Box<T> {
    constructor(readonly value: T) {}
    pair(other: T): T[] {
        return Box.#wrapped<T>(this, other);
    }

    static #wrapped<T>(self: Box<T>, other: T): T[] {
        return [self.value, other];
    }
}

if (new Box("a").pair("b").join() !== "a,b") throw new Error("pair");

export {};
