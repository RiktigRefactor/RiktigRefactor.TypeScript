export {};

function outer() {
    function /*|*/isNaN(n: number) {
        return false;
    }
    return isNaN(NaN);
}

function other() {
    return isNaN(NaN);
}

if (outer() !== false || other() !== true) throw new Error("wrong");
