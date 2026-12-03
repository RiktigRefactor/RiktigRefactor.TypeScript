export {};
const fns: (() => number)[] = [];
/*|*/for (let i = 0; i < 3; i++) {
    fns.push(() => i * 2);
}
const r = fns.map((f) => f());
if (r.join() !== "0,2,4") throw new Error(r.join());
