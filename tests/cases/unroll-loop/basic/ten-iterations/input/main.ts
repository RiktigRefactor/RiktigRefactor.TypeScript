export {};
let total = 0;
/*|*/for (let i = 1; i <= 10; i++) {
    total += i;
}
if (total !== 55) throw new Error(String(total));
