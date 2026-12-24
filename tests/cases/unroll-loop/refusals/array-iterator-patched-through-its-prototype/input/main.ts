const iteratorPrototype = Object.getPrototypeOf([].values()) as Iterator<number>;
const originalNext = iteratorPrototype.next;
iteratorPrototype.next = function (this: Iterator<number>) {
    const { done, value } = originalNext.call(this) as IteratorYieldResult<number>;
    return { done: done as false, value: value * 100 };
};

let seen = "";
/*|*/for (const value of [1, 2]) {
    seen += value + " ";
}
iteratorPrototype.next = originalNext;
if (seen !== "100 200 ") throw new Error(seen);
