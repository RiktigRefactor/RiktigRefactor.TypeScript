export {};
const seen: number[] = [];
/*|*/for (let n of [1, 2]) {
    n = n * 3;
    seen.push(n);
}
if (seen.join() !== "3,6") throw new Error(seen.join());
