export {};

function classify(n: number) {
    /*|*/if (n < 0) {
        return "negative";
    } else {
        const doubled = n * 2;
        return "doubled " + doubled;
    }
}

if (classify(-1) !== "negative" || classify(4) !== "doubled 8") throw new Error("wrong");
