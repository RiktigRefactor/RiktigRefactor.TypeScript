export {};
const fns: (() => number)[] = [];
/*|*/for (var n of [1, 2]) {
    fns.push(() => n);
}
if (fns.map((f) => f()).join() !== "2,2") throw new Error("wrong");
