class Shape {
    side = 3;
    area() {
        return /*[*/this.side * this.side/*]*/;
    }
    static unit = new Shape().area();
}

if (Shape.unit !== 9) throw new Error(String(Shape.unit));

export {};
