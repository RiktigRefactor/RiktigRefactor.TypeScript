export {};
const seen: number[] = [];
/*|*/for (let i = 10; i > 0; i -= 5) {
    seen.push(i);
}
if (seen.join() !== "10,5") throw new Error(seen.join());
