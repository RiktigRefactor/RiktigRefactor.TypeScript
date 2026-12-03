export {};
let total = 0;
/*|*/for (let i = 0; i < 11; i++) {
    total += i;
}
if (total !== 55) throw new Error(String(total));
