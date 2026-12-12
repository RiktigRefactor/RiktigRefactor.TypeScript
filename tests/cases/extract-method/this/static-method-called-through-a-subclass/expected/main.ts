class Base {
    static label = "base";
    static describe() {
        return Base.#bracketed(this);
    }

    static #bracketed(self: typeof Base): string {
        return "<" + self.label + ">";
    }
}

class Sub extends Base {
    static override label = "sub";
}

if (Sub.describe() !== "<sub>" || Base.describe() !== "<base>") throw new Error(Sub.describe());

export {};
