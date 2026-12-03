export {};

function score(tie: boolean, endgame: boolean) {
    let result = "start";
    if (tie) {
        result = "tie";
    } else if (endgame) {
        result = "end";
    } else {
        result = result + "-running";
    }
    return /*|*/result;
}

if (score(true, false) !== "tie" || score(false, true) !== "end" || score(false, false) !== "start-running") throw new Error("wrong");
