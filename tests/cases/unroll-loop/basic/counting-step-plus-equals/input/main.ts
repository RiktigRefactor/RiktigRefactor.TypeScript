export {};
const seen: number[] = [];
/*|*/for (let i = 0; i < 10; i += 3) {
    seen.push(i);
}
if (seen.join() !== "0,3,6,9") throw new Error(seen.join());
