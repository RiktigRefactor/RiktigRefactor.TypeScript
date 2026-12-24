export function makeCounter() {
    function /*|*/counter() {
        return 1;
    }
    return counter;
}

if (makeCounter() === makeCounter()) throw new Error("same function");
