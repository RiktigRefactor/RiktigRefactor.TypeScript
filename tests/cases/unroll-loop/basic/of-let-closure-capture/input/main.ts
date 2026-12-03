export {};
const readers: (() => number)[] = [];
/*|*/for (let n of [1, 2, 3]) {
    readers.push(() => n);
}
const read = readers.map((reader) => reader());
if (read.join() !== "1,2,3") throw new Error(read.join());
