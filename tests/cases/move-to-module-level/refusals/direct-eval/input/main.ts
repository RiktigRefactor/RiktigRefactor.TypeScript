export {};

function outer() {
    function /*|*/inner() {
        return 1;
    }
    return eval("inner()");
}

if (outer() !== 1) throw new Error("wrong");
