export {};
const seen: number[] = [];
{
    let i: number = 0;
    seen.push(i);
    {
        const i = 9;
        seen.push(i);
    }
}
{
    let i: number = 1;
    seen.push(i);
    {
        const i = 9;
        seen.push(i);
    }
}
if (seen.join() !== "0,9,1,9") throw new Error(seen.join());
