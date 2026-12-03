export {};
let total = 0;
{
    const n: number = 1;
    total += n * 10;
}
{
    const n: number = 2;
    total += n * 10;
}
{
    const n: number = 3;
    total += n * 10;
}
if (total !== 60) throw new Error(String(total));
