export {};
const seen: number[] = [];
{
    let i: number = 0;
    seen.push(i);
}
{
    let i: number = 3;
    seen.push(i);
}
{
    let i: number = 6;
    seen.push(i);
}
{
    let i: number = 9;
    seen.push(i);
}
if (seen.join() !== "0,3,6,9") throw new Error(seen.join());
