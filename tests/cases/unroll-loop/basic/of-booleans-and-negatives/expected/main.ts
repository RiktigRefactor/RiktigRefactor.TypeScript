export {};
const out: string[] = [];
{
    const flag: boolean = true;
    out.push(String(flag));
}
{
    const flag: boolean = false;
    out.push(String(flag));
}
for (const n of [-1, -2]) {
    out.push(String(n));
}
if (out.join() !== "true,false,-1,-2") throw new Error(out.join());
