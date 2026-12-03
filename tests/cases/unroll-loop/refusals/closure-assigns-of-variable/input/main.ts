export {};
const bump: (() => number)[] = [];
/*|*/for (let n of [10, 20]) {
    bump.push(() => ++n);
}
const r = [bump[0](), bump[0](), bump[1]()];
if (r.join() !== "11,12,21") throw new Error(r.join());
