export {};
const seen: number[] = [];
{
    let i: number = 10;
    seen.push(i);
}
{
    let i: number = 5;
    seen.push(i);
}
if (seen.join() !== "10,5") throw new Error(seen.join());
