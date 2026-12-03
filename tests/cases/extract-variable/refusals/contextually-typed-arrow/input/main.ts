function transform(items: number[], change: (n: number) => number) {
    return items.map(change);
}
const numbers = [1, 2, 3];

const doubled = transform(numbers, /*[*/(n) => n * 2/*]*/);

if (doubled.join() !== "2,4,6") throw new Error("transform");
export {};
