export {};
let hits = 0;
/*|*/for (let i = 5; i < 6; i++) {
    hits += i;
}
if (hits !== 5) throw new Error(String(hits));
