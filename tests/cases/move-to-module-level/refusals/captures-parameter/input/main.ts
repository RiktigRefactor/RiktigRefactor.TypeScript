export {};

function outer(base: number) {
    function /*|*/add(n: number) {
        return n + base;
    }
    return add(1);
}

if (outer(10) !== 11) throw new Error("wrong");
