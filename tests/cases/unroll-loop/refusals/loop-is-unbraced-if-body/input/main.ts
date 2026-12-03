export {};
let total = 0;
const enabled = false;
if (enabled)
    /*|*/for (let i = 1; i <= 2; i++) {
        total += i;
    }
if (total !== 0) throw new Error(String(total));
