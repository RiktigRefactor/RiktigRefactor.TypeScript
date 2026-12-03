export {};
let total = 0;
/*|*/for (let i = 0; i < 3; i++) total += i;
if (total !== 3) throw new Error(String(total));
