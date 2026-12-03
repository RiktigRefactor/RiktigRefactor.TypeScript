export {};
const out: number[] = [];
/*|*/for (let i = 0; i < 2; i++) {
    const doubled = i * 2;
    out.push(doubled);
}
const doubled = 99;
if (out.join() !== "0,2" || doubled !== 99) throw new Error(out.join());
