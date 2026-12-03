export {};

const out: number[] = [];
for (const n of [1, 2, 3, 4, 5, 6]) {
    /*|*/if (n === 5) {
        break;
    } else {
        if (n % 2 === 0) {
            continue;
        }
        out.push(n);
    }
}

if (out.join(",") !== "1,3") throw new Error(out.join(","));
