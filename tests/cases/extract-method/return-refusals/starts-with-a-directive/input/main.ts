function run(this: unknown, value: number) {
    /*[*/"use strict";
    if (value > 0) return typeof this;
    return "none";/*]*/
}

if (run(1) !== "undefined") throw new Error("run");
