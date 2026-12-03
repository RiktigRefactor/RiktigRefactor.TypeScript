export {};
const seen: number[] = [];
{
    let i: number = 1;
    seen.push(i);
}
{
    let i: number = 2;
    seen.push(i);
}
{
    let i: number = 3;
    seen.push(i);
}
if (seen.join() !== "1,2,3") throw new Error(seen.join());
