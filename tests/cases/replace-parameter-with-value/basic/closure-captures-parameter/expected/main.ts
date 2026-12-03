function makeCounter() {
    let start: number = 5;
    return () => ++start;
}

const next = makeCounter();
next();
if (next() !== 7) throw new Error("bad");
