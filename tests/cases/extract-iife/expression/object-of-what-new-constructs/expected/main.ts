class Shape {
    constructor(readonly sides: number) {}
}
const registries = [{ Shape }];

export function make(index: number, sides: number) {
    return new (((index: number): { Shape: typeof Shape; } => registries[index])(index)).Shape(sides);
}

if (make(0, 3).sides !== 3) throw new Error("make");
