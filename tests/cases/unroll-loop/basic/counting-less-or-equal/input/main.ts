export {};
const seen: number[] = [];
/*|*/for (let i = 1; i <= 3; i++) {
    seen.push(i);
}
if (seen.join() !== "1,2,3") throw new Error(seen.join());
