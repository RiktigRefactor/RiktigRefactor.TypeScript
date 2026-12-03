export {};
const seen: number[] = [];
{
    let i: number = -2;
    seen.push(i);
}
{
    let i: number = -1;
    seen.push(i);
}
{
    let i: number = 0;
    seen.push(i);
}
if (seen.join() !== "-2,-1,0") throw new Error(seen.join());
