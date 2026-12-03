export {};

function classify(n: number) {
    let label = "";
    if (n < 0) {
        return "negative";
    } else if (n === 0) {
        return "zero";
    } else {
        return "positive";
    }
}

if (classify(-1) !== "negative" || classify(0) !== "zero" || classify(5) !== "positive") throw new Error("wrong");
