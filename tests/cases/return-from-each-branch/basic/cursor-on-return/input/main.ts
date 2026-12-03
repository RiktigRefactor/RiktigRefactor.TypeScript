export {};

function classify(n: number) {
    let label = "";
    if (n < 0) {
        label = "negative";
    } else if (n === 0) {
        label = "zero";
    } else {
        label = "positive";
    }
    return /*|*/label;
}

if (classify(-1) !== "negative" || classify(0) !== "zero" || classify(5) !== "positive") throw new Error("wrong");
