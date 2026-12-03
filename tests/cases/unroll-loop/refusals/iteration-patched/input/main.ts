export {};
const original = Array.prototype[Symbol.iterator];
let total = 0;
/*|*/for (const n of [1, 2, 3]) {
    total += n;
}
if (total !== 6 || original === undefined) throw new Error(String(total));
