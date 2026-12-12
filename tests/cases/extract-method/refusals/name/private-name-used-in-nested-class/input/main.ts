class Outer {
    value = 1;
    static Inner = class {
        #helper = 5;
        read() {
            return this.#helper;
        }
    };
    get() {
        return /*[*/this.value + 1/*]*/;
    }
}

if (new Outer().get() !== 2 || new Outer.Inner().read() !== 5) throw new Error("get");

export {};
