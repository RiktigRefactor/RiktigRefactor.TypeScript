export {};
let total = 0;
{
    let i: number = 1;
    total += i;
}
{
    let i: number = 2;
    total += i;
}
{
    let i: number = 3;
    total += i;
}
{
    let i: number = 4;
    total += i;
}
{
    let i: number = 5;
    total += i;
}
{
    let i: number = 6;
    total += i;
}
{
    let i: number = 7;
    total += i;
}
{
    let i: number = 8;
    total += i;
}
{
    let i: number = 9;
    total += i;
}
{
    let i: number = 10;
    total += i;
}
if (total !== 55) throw new Error(String(total));
