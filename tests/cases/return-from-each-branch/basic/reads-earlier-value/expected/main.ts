export {};

function score(tie: boolean, endgame: boolean) {
    let result = "start";
    if (tie) {
        return "tie";
    } else if (endgame) {
        return "end";
    } else {
        return result + "-running";
    }
}

if (score(true, false) !== "tie" || score(false, true) !== "end" || score(false, false) !== "start-running") throw new Error("wrong");
