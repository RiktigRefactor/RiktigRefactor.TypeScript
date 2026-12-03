export {};

function sign(n: number) {
    let s: string;
    if (n < 0) s = "-";
    else if (n > 0) s = "+";
    else s = "0";
    return /*|*/s;
}

if (sign(-3) !== "-" || sign(3) !== "+" || sign(0) !== "0") throw new Error("wrong");
