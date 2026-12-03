function f(this: unknown) {
    /*[*/"use strict"/*]*/;
    return this === undefined;
}

if (!f.call(undefined)) throw new Error("strict");
export {};
