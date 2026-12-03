function f(LIMIT: number) {
    return LIMIT + /*[*/1/*]*/;
}

if (f(5) !== 6) throw new Error("f");
export {};
