class Box<T> {
    constructor(readonly value: T) {}
    pair(other: T): T[] {
        return /*[*/[this.value, other]/*]*/;
    }
}

if (new Box("a").pair("b").join() !== "a,b") throw new Error("pair");

export {};
