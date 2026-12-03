export {};
let total = 0;
/*|*/for (const n of [1, 2, 3]) {
    total += n * 10;
}
if (total !== 60) throw new Error(String(total));
