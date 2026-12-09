function noop(/*|*/unused: number) {
    "use strict";
    return (function (this: unknown) {
        return this === undefined;
    })();
}

if (!noop(7)) throw new Error("directive lost");
