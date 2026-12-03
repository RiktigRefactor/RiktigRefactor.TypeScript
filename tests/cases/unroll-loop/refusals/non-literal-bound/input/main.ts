export {};
const limit = 3;
let total = 0;
/*|*/for (let i = 0; i < limit; i++) {
    total += i;
}
if (total !== 3) throw new Error(String(total));
