export {};
const seen: number[] = [];
/*|*/for (let i = 0; i < 2; i++) {
    const i = 5;
    seen.push(i);
}
if (seen.join() !== "5,5") throw new Error(seen.join());
