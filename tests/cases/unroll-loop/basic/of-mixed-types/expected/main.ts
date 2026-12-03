export {};
const seen: string[] = [];
{
    const item: string | number = 1;
    seen.push(typeof item);
}
{
    const item: string | number = "two";
    seen.push(typeof item);
}
{
    const item: string | number = 3;
    seen.push(typeof item);
}
if (seen.join() !== "number,string,number") throw new Error(seen.join());
