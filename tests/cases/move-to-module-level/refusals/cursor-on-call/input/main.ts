export {};

function outer() {
    function inner() {
        return 1;
    }
    return /*|*/inner();
}

if (outer() !== 1) throw new Error("wrong");
