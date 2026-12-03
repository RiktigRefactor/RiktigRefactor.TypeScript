function f(/*|*/o: { n: number }) {
    return o.n;
}

if (f({ n: 1 }) !== 1) throw new Error("bad");
