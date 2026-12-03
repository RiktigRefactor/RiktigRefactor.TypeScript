export {};
let total = 0;
/*|*/for (const n of [1, 2, 3]) {
    if (n === 2) continue;
    total += n;
}
if (total !== 4) throw new Error(String(total));
