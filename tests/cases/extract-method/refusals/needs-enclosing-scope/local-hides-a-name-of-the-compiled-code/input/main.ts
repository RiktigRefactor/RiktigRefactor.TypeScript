export let count = 0;

export function increment(exports: { count: number }) {
    /*[*/count += 1;/*]*/
    return exports.count;
}

if (increment({ count: 7 }) < 1) throw new Error("increment");
