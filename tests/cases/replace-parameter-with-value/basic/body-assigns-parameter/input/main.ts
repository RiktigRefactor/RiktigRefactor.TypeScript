function runningScore(scores: number[], /*|*/result: string) {
    for (let n = 0; n < scores.length; n++) {
        if (n > 0) result += "-";
        result += String(scores[n]);
    }
    return result;
}

if (runningScore([1, 2, 3], "") !== "1-2-3") throw new Error(runningScore([1, 2, 3], ""));
if (runningScore([], "") !== "") throw new Error("empty");
