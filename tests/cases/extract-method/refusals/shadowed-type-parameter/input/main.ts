class Box<T> {
    constructor(readonly value: T) {}
    with<T>(other: T) {
        return /*[*/[this.value, other] as unknown[]/*]*/;
    }
}

if (new Box(1).with("a").join() !== "1,a") throw new Error("with");

export {};
