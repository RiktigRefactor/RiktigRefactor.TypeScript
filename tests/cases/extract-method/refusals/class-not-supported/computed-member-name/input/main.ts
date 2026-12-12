class Outer {
    #seed = "k";
    make() {
        const outer: Outer = this;
        class Inner {
            [(() => /*[*/outer.#seed + "1"/*]*/)()]() {
                return 1;
            }
        }
        return Inner;
    }
}

const made = new Outer().make();
if (!Object.getOwnPropertyNames(made.prototype).includes("k1")) throw new Error("make");

export {};
