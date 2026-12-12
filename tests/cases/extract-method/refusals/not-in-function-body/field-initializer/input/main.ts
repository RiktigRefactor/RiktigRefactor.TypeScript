class Pair {
    base = 2;
    doubled = /*[*/this.base * 2/*]*/;
}

if (new Pair().doubled !== 4) throw new Error("doubled");

export {};
