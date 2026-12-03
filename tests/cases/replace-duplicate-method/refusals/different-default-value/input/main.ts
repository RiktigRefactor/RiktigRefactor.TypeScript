export {};

function base(n = 1) {
    return n * 2;
}

function /*|*/other(n = 5) {
    return n * 2;
}

if (base() !== 2 || other() !== 10) throw new Error("wrong");
