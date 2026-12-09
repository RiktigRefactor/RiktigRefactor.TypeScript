function noop() {
    "use strict";
    let unused: number = 7;
    return (function (this: unknown) {
        return this === undefined;
    })();
}

if (!noop()) throw new Error("directive lost");
