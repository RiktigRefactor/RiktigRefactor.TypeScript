export {};
const readers: (() => number)[] = [];
{
    let n: number = 1;
    readers.push(() => n);
}
{
    let n: number = 2;
    readers.push(() => n);
}
{
    let n: number = 3;
    readers.push(() => n);
}
const read = readers.map((reader) => reader());
if (read.join() !== "1,2,3") throw new Error(read.join());
