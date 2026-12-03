export {};
const seen: number[] = [];
/*|*/for (let i = 0; i < 6; i++) {
    seen.push(i);
    i++;
}
if (seen.join() !== "0,2,4") throw new Error(seen.join());
