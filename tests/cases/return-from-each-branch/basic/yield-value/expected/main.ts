export {};

function* ask(flag: boolean): Generator<number, number, number> {
    let answer = 0;
    if (flag) {
        return (yield 1);
    } else {
        return (yield 2);
    }
}

const first = ask(true);
const second = ask(false);
if (first.next().value !== 1 || second.next().value !== 2) throw new Error("yields");
const done = first.next(10);
if (!done.done || done.value !== 10) throw new Error("result");
