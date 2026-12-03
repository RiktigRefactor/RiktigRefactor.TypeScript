export {};
const fns: (() => number)[] = [];
{
    let i: number = 0;
    fns.push(() => i * 2);
}
{
    let i: number = 1;
    fns.push(() => i * 2);
}
{
    let i: number = 2;
    fns.push(() => i * 2);
}
const r = fns.map((f) => f());
if (r.join() !== "0,2,4") throw new Error(r.join());
