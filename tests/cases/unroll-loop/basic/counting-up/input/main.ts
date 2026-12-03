export {};
const seen: number[] = [];
/*|*/for (let i = 0; i < 3; i++) {
    seen.push(i);
}
if (seen.join() !== "0,1,2") throw new Error(seen.join());
