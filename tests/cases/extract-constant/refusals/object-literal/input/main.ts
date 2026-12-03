function make() {
    return /*[*/{ a: 1 }/*]*/;
}

if (make() === make()) throw new Error("shared");
export {};
