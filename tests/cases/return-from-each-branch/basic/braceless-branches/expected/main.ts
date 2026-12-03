export {};

function sign(n: number) {
    let s: string;
    if (n < 0) return "-";
    else if (n > 0) return "+";
    else return "0";
}

if (sign(-3) !== "-" || sign(3) !== "+" || sign(0) !== "0") throw new Error("wrong");
