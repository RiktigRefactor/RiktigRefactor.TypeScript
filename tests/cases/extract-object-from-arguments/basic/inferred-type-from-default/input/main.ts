export {};

function /*|*/line(qty = 2, label = "x"): string {
    return label.repeat(qty);
}

if (line(2) !== "xx" || line(3, "y") !== "yyy") throw new Error(line(2));
