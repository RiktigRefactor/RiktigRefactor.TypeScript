class Base {
    kind = "base";
}

class Derived extends Base {
    label = "";
    constructor(name: string) {
        super();
        Derived.#initialize(this, name);
    }

    static #initialize(self: Derived, name: string): void {
        self.label = self.kind + ":" + name;
    }
}

if (new Derived("d").label !== "base:d") throw new Error("label");

export {};
