export {};
let total = 0;
/*|*/for (let i = 0; i < 5; i++) {
    if (i === 2) break;
    total += i;
}
if (total !== 1) throw new Error(String(total));
