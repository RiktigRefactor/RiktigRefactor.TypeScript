export {};

function inner() {
    return 5;
}

function outer() {
    function middle() {
        return inner() + 1;
    }
    return middle();
}

if (outer() !== 6) throw new Error(String(outer()));
