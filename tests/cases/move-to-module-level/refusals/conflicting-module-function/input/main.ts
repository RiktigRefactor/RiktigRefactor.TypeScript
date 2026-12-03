export {};

function helper() {
    return 1;
}

function outer() {
    function /*|*/helper() {
        return 2;
    }
    return helper();
}

if (outer() !== 2 || helper() !== 1) throw new Error("wrong");
