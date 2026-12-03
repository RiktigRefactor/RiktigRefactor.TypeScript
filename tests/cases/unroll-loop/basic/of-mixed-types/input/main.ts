export {};
const seen: string[] = [];
/*|*/for (const item of [1, "two", 3]) {
    seen.push(typeof item);
}
if (seen.join() !== "number,string,number") throw new Error(seen.join());
