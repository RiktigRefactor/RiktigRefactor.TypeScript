export {};

function sign(n: number) {
    /*|*/if (n < 0) {
        return "negative";
    } else if (n === 0) {
        return "zero";
    } else {
        return "positive";
    }
}

if (sign(-3) !== "negative" || sign(0) !== "zero" || sign(2) !== "positive") throw new Error("wrong");
