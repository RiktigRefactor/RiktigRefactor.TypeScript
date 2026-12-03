export {};
let hits = 0;
{
    let i: number = 5;
    hits += i;
}
if (hits !== 5) throw new Error(String(hits));
