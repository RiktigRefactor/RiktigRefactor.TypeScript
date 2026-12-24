class Café {
    static title = "coffee";
}

export function labeler(kind: typeof Café) {
    return (Café: any): string => {
        return /*[*/kind.title + Café/*]*/;
    };
}

if (labeler(Café)(1) !== "coffee1") throw new Error("labeler");
