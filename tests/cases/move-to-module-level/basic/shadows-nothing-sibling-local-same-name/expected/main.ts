export {};

function other() {
    const twice = 10;
    return twice;
}

function helper() {
    return 1;
}

function outer() {
    return helper() + other();
}

if (outer() !== 11) throw new Error(String(outer()));
