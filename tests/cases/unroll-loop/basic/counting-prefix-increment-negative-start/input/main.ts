export {};
const seen: number[] = [];
/*|*/for (let i = -2; i < 1; ++i) {
    seen.push(i);
}
if (seen.join() !== "-2,-1,0") throw new Error(seen.join());
