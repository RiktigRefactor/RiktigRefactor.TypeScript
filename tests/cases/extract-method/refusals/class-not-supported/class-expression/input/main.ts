const Greeter = class {
    name = "g";
    greet() {
        return /*[*/"hi " + this.name/*]*/;
    }
};

if (new Greeter().greet() !== "hi g") throw new Error("greet");

export {};
