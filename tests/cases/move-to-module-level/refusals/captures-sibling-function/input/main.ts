export {};

function outer() {
    function one() {
        return 1;
    }
    function /*|*/two() {
        return one() + 1;
    }
    return two();
}

if (outer() !== 2) throw new Error("wrong");
