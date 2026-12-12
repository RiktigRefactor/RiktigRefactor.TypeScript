class Shape {
    side = 2;
    clone() {
        const copy = /*[*/Object.assign(Object.create(Object.getPrototypeOf(this)), this) as this/*]*/;
        return copy;
    }
}

if (new Shape().clone().side !== 2) throw new Error("clone");

export {};
