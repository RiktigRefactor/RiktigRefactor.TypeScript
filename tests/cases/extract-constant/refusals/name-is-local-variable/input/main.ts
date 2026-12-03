function f() {
    const LIMIT = 5;
    return LIMIT + /*[*/1/*]*/;
}

if (f() !== 6) throw new Error("f");
export {};
