export {};
let calls = 0;
const next = () => ++calls;
let total = 0;
/*|*/for (const n of [next(), 2]) {
    total += n;
}
if (total !== 3) throw new Error(String(total));
