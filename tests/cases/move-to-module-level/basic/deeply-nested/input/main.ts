export {};

function outer() {
    function middle() {
        function /*|*/inner() {
            return 5;
        }
        return inner() + 1;
    }
    return middle();
}

if (outer() !== 6) throw new Error(String(outer()));
