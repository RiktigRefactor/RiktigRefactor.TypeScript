export {};
const seen: number[] = [];
/*|*/for (let i = 3; i > 0; i--) {
    seen.push(i);
}
if (seen.join() !== "3,2,1") throw new Error(seen.join());
