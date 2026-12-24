class $Coffee {
    static title = "coffee";
}

export function labeler(kind: typeof $Coffee) {
    return ($Coffee: any): string => {
        return /*[*/kind.title + $Coffee/*]*/;
    };
}

if (labeler($Coffee)(1) !== "coffee1") throw new Error("labeler");
