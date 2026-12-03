export {};
const out: number[] = [];
{
    let i: number = 0;
    const doubled = i * 2;
    out.push(doubled);
}
{
    let i: number = 1;
    const doubled = i * 2;
    out.push(doubled);
}
const doubled = 99;
if (out.join() !== "0,2" || doubled !== 99) throw new Error(out.join());
