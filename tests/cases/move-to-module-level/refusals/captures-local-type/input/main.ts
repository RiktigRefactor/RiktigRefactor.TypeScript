export {};

function outer() {
    type Pair = [number, number];
    function /*|*/make(): Pair {
        return [1, 2];
    }
    return make();
}

if (outer()[1] !== 2) throw new Error("wrong");
