export {};

function* ask(flag: boolean): Generator<number, number, number> {
    let answer = 0;
    if (flag) {
        answer = yield 1;
    } else {
        answer = yield 2;
    }
    return /*|*/answer;
}

const first = ask(true);
const second = ask(false);
if (first.next().value !== 1 || second.next().value !== 2) throw new Error("yields");
const done = first.next(10);
if (!done.done || done.value !== 10) throw new Error("result");
