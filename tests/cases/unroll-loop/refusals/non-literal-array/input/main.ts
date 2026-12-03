export {};
const items = [1, 2];
let total = 0;
/*|*/for (const n of items) {
    total += n;
}
if (total !== 3) throw new Error(String(total));
