export {};
let total = 0;
{
    let i: number = 0;
    total += i;
}
{
    let i: number = 1;
    total += i;
}
if (total !== 1) throw new Error(String(total));
