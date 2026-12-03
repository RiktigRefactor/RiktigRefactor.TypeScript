export {};
const out: string[] = [];
/*|*/for (const flag of [true, false]) {
    out.push(String(flag));
}
for (const n of [-1, -2]) {
    out.push(String(n));
}
if (out.join() !== "true,false,-1,-2") throw new Error(out.join());
