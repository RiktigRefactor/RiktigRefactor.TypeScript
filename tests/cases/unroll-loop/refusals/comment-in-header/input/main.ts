export {};
let total = 0;
/*|*/for (let i = 0; i < 2; i++ /* twice */) {
    total += i;
}
if (total !== 1) throw new Error(String(total));
