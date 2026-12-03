export {};

function other() {
    const twice = 10;
    return twice;
}

function outer() {
    function /*|*/helper() {
        return 1;
    }
    return helper() + other();
}

if (outer() !== 11) throw new Error(String(outer()));
