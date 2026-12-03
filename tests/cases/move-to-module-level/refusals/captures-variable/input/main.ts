export {};

function outer() {
    const base = 10;
    function /*|*/add(n: number) {
        return n + base;
    }
    return add(1);
}

if (outer() !== 11) throw new Error("wrong");
