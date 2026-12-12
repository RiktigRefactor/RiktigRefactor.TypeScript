namespace Shapes {
    const unit = 2;
    export function scale(side: number) {
        return /*[*/side * unit/*]*/;
    }
}

if (Shapes.scale(3) !== 6) throw new Error("scale");

export {};
