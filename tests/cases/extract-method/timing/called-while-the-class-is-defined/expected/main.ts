class Shape {
    side = 3;
    area() {
        return Shape.#computeArea(this);
    }

    static #computeArea(self: Shape): number {
        return self.side * self.side;
    }
    static unit = new Shape().area();
}

if (Shape.unit !== 9) throw new Error(String(Shape.unit));

export {};
