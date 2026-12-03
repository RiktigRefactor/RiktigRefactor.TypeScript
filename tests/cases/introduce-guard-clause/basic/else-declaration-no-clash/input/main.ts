export {};

function f(n: number) {
    /*|*/if (n < 0) {
        const label = "neg";
        return label;
    } else {
        const label = "non-negative";
        return label;
    }
}

if (f(-1) !== "neg" || f(1) !== "non-negative") throw new Error("wrong");
