function makeCounter(/*|*/start: number) {
    return () => ++start;
}

const next = makeCounter(5);
next();
if (next() !== 7) throw new Error("bad");
