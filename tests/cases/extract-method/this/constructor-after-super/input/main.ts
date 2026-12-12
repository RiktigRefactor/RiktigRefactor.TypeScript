class Base {
    kind = "base";
}

class Derived extends Base {
    label = "";
    constructor(name: string) {
        super();
        /*[*/this.label = this.kind + ":" + name;/*]*/
    }
}

if (new Derived("d").label !== "base:d") throw new Error("label");

export {};
