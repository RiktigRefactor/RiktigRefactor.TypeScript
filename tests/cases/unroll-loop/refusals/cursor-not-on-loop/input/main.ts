export {};
let total = 0;
/*|*/total += 1;
for (let i = 0; i < 2; i++) {
    total += i;
}
if (total !== 2) throw new Error(String(total));
