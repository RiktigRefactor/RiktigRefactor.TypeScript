class Shape {
    constructor(readonly sides: number) {}
}
const registries = [{ Shape }];

export function make(index: number, sides: number) {
    return new (registryAt(index)).Shape(sides);
}

function registryAt(index: number): { Shape: typeof Shape; } {
    return registries[index];
}

if (make(0, 3).sides !== 3) throw new Error("make");
