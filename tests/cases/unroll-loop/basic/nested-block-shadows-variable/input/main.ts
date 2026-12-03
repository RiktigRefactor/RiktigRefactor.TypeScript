export {};
const seen: number[] = [];
/*|*/for (let i = 0; i < 2; i++) {
    seen.push(i);
    {
        const i = 9;
        seen.push(i);
    }
}
if (seen.join() !== "0,9,1,9") throw new Error(seen.join());
